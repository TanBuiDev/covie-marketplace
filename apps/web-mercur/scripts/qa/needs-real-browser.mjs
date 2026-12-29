// Opt-in real browser acceptance. Never point this at an existing database or a public site.
// Both loopback surfaces must serve the high-entropy marker from the owned disposable PostGIS.
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const mode = process.argv[2];
assert(
  ['--prepare', 'off', 'on', 'off-after'].includes(mode),
  'Expected --prepare, off, on or off-after.'
);
const id = process.env.COVIE_NEEDS_QA_NONCE || '';
const pg = process.env.COVIE_NEEDS_QA_PG_ID || '';
assert(/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id), 'Disposable UUID missing.');
assert(/^[a-f0-9]{64}$/.test(pg), 'A full disposable PostGIS container ID is required.');
const docker = args =>
  cp
    .execFileSync('docker', args, {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    .trim();
assert.equal(
  docker(['inspect', '-f', '{{ index .Config.Labels "covie.qa.needs-isolated" }}', pg]),
  id,
  'Wrong test container.'
);
const q = sql =>
  docker([
    'exec',
    pg,
    'psql',
    '-At',
    '-v',
    'ON_ERROR_STOP=1',
    '-U',
    'covie',
    '-d',
    'covie',
    '-c',
    sql
  ]);
const catP = '55555555-5555-4555-8555-555555555553',
  catS = '55555555-5555-4555-8555-555555555554',
  resaleOffer = '88888888-8888-4888-8888-888888888883';
const marker = 'needs-qa-' + id;
// The repository's deterministic local seed has distinct ui-* duplicate categories. Expose only
// its two test categories under ordinary slugs, in this label-verified disposable container only.
if (mode === '--prepare') {
  assert.equal(
    q("select count(*) from categories where id in ('" + catP + "','" + catS + "')"),
    '2',
    'Load the repository UI fixture first.'
  );
  q(
    "update categories set slug='" +
      marker +
      "' where id='" +
      catP +
      "'; update categories set slug='" +
      marker +
      "-service' where id='" +
      catS +
      "';"
  );
  console.log('Prepared isolated browser fixture category marker.');
  process.exit(0);
}
const origin = v => {
  assert(/^\d{1,5}$/.test(v || ''));
  const p = Number(v);
  assert(p >= 1024 && p <= 65535);
  return 'http://127.0.0.1:' + p;
};
const api = origin(process.env.COVIE_NEEDS_QA_API_PORT),
  web = origin(process.env.COVIE_NEEDS_QA_WEB_PORT);
assert.notEqual(api, web);
const contains = roots =>
  Array.isArray(roots) &&
  roots.some(row => (row.id === catP && row.slug === marker) || contains(row.children));
for (const base of [api, web]) {
  const r = await fetch(base + '/api/v1/categories/tree', {
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  assert(
    r.ok && contains(await r.json()),
    'Refusing to authenticate or write: wrong disposable surface.'
  );
}
const fixturePath = process.env.COVIE_NEEDS_QA_FIXTURE;
assert(
  fixturePath && path.isAbsolute(fixturePath),
  'Pass only the freshly generated disposable fixture.'
);
const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const lab = process.env.COVIE_NEEDS_QA_SCREEN_DIR;
if (lab) assert(path.isAbsolute(lab) && fs.statSync(lab).isDirectory());
const enabled = mode === 'on';
const { chromium, expect } = createRequire(new URL('../../../web/package.json', import.meta.url))(
  '@playwright/test'
);
const executablePath = [
  process.env.COVIE_PLAYWRIGHT_CHROME,
  chromium.executablePath(),
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
].find(p => p && fs.existsSync(p));
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {})
});
const own = id => '/api/v1/me/need-requests/' + id;
const ctx = async () => {
  const c = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce'
  });
  await c.route('**/*', r =>
    [api, web].includes(new URL(r.request().url()).origin) ? r.continue() : r.abort()
  );
  return c;
};
const buyer = await ctx(),
  seller = await ctx(),
  other = await ctx(),
  guest = await ctx();
const errors = [];
const call = async (c, p, method = 'GET', body, headers = {}) => {
  assert(p.startsWith('/api/v1/'));
  if (method !== 'GET') {
    let resp = await c.request.get(api + '/api/v1/auth/csrf');
    assert.equal(resp.status(), 200);
    const t = await resp.json();
    headers = { ...headers, [t.headerName]: t.token };
  }
  return await c.request.fetch(api + p, {
    method,
    headers: { Origin: web, ...headers },
    data: body,
    maxRedirects: 0
  });
};
const ok = async (r, s = 200) => {
  if (r.status() !== s) {
    let j = await r.json().catch(() => null);
    throw Error(
      'HTTP ' +
        r.status() +
        ' != ' +
        s +
        ' ' +
        new URL(r.url()).pathname +
        ' ' +
        (j?.error?.code ?? '')
    );
  }
  return await r.json();
};
const checkLogin = async (c, email, password) => {
  await ok(await call(c, '/api/v1/auth/login', 'POST', { email, password, rememberMe: false }));
};
const checkUrl = async (p, url) =>
  p.goto(web + url, { waitUntil: 'domcontentloaded', timeout: 60000 });
const page = async c => {
  let p = await c.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(String(e)));
  return p;
};
const bp = await page(buyer),
  sp = await page(seller);
const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
let created = 0;
async function publish(kind, extras = false) {
  await checkUrl(bp, '/needs');
  const group = bp.getByRole('radiogroup', { name: 'Loại nhu cầu' });
  await expect(group).toBeVisible({ timeout: 30000 });
  const name = { PRODUCT: 'Sản phẩm', SERVICE: 'Dịch vụ', RESALE: 'Đồ thanh lý' }[kind];
  await group.getByText(name, { exact: true }).click();
  const desc =
    (kind === 'SERVICE'
      ? 'Tìm dịch vụ sửa khóa tại nhà'
      : kind === 'RESALE'
        ? 'Tìm kệ gỗ thanh lý còn sử dụng tốt'
        : 'Tìm rau củ tươi theo mùa') +
    ' ' +
    randomUUID().slice(0, 6);
  await bp.locator('#need-title').fill(desc);
  await bp.locator('#need-category').selectOption(kind === 'SERVICE' ? catS : catP);
  await bp.locator('#need-location').selectOption(f.addressId);
  if (extras) {
    await bp.locator('summary').filter({ hasText: 'Ngân sách' }).click();
    await bp.getByLabel('Từ (VNĐ)').fill('200000');
    await bp.getByLabel('Đến (VNĐ)').fill('500000');
    await bp.locator('summary').filter({ hasText: 'Thời gian' }).click();
    await bp.locator('input[type=date]').fill(date);
    await bp.locator('summary').filter({ hasText: 'Số lượng' }).click();
    await bp.getByLabel('Số lượng cần mua').fill('1');
    const b64 = await bp.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 28;
      c.height = 18;
      const g = c.getContext('2d');
      g.fillStyle = '#8a6851';
      g.fillRect(0, 0, 28, 18);
      return c.toDataURL('image/png').split(',')[1];
    });
    await bp.locator('input[type=file]').setInputFiles({
      name: 'local-fixture.png',
      mimeType: 'image/png',
      buffer: Buffer.from(b64, 'base64')
    });
    await expect(bp.getByRole('button', { name: 'Bỏ ảnh 1' })).toBeVisible();
  }
  const resp = bp.waitForResponse(
    r => new URL(r.url()).pathname === '/api/v1/me/need-requests' && r.request().method() === 'POST'
  );
  await bp.getByTestId('need-submit-btn').click();
  const r = await resp,
    post = r.request().postDataJSON();
  const n = await ok(r, 201);
  assert.equal(post.addressId, f.addressId);
  assert.equal(n.description, desc);
  assert.equal(n.type, kind === 'SERVICE' ? 'SERVICE' : 'PRODUCT');
  if (!enabled) {
    for (const k of [
      'listingKind',
      'desiredOn',
      'budgetMinVnd',
      'budgetMaxVnd',
      'referenceImages',
      'requestedQuantity'
    ])
      assert(!(k in post));
  }
  if (extras) {
    assert.equal(n.listingKind, 'RESALE');
    assert.equal(n.imageCount, 1);
    assert.equal(n.requestedQuantity, 1);
    assert.equal(n.budgetMinVnd, 200000);
    assert.equal(n.budgetMaxVnd, 500000);
    assert.equal(n.desiredOn, date);
  }
  await expect(bp.getByTestId('need-card-' + n.id)).toBeVisible({ timeout: 15000 });
  created++;
  return n;
}
const orderCount = need => {
  assert(/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(need));
  return q("select count(*) from orders where source_need_request_id='" + need + "'");
};
async function layout(p, check, tag, restore = async () => {}) {
  let isSeller = new URL(p.url()).pathname.startsWith('/seller/');
  for (const theme of ['light', 'dark']) {
    await p.evaluate(
      ([key, v]) => localStorage.setItem(key, v),
      [isSeller ? 'covie_seller_theme' : 'covie_theme', theme]
    );
    await p.emulateMedia({ colorScheme: theme });
    await p.reload({ waitUntil: 'domcontentloaded' });
    await restore();
    await expect(check).toBeVisible({ timeout: 30000 });
    await expect
      .poll(() =>
        p.locator('html').getAttribute(isSeller ? 'data-mercur-seller-theme' : 'data-theme')
      )
      .toBe(theme);
    for (const width of [320, 768, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      await expect(check).toBeVisible();
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'document overflow at ' + width + '/' + theme
      );
      if (lab && width !== 768) {
        if (tag === 'seller') await check.scrollIntoViewIfNeeded();
        else await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await p.screenshot({
          path: path.join(lab, 'actual-' + tag + '-' + width + '-' + theme + '.png')
        });
      }
    }
  }
}
try {
  await checkLogin(buyer, f.buyerEmail, f.buyerPassword);
  const cap = await ok(await call(buyer, own('composer-capabilities')));
  assert.equal(cap.enhancedWritesEnabled, enabled);
  if (mode === 'off-after') {
    // Exercise the same V051-aware fallback after a completed enhanced write, not an old binary.
    const recent = await ok(await call(buyer, '/api/v1/me/need-requests?limit=50'));
    const saved = recent.items.find(
      n => n.listingKind === 'RESALE' && n.imageCount === 1 && n.status === 'FULFILLED'
    );
    assert(saved, 'Run on first: a fulfilled illustrated smoke request is required.');
    const detail = await ok(await call(buyer, own(saved.id)));
    assert.equal(detail.budgetMaxVnd, 500000);
    assert(
      detail.fulfilledOrderId && detail.relatedOrders.some(o => o.id === detail.fulfilledOrderId)
    );
    assert.equal((await call(buyer, own(saved.id) + '/images/0')).status(), 200);
    await checkUrl(bp, '/needs/' + saved.id);
    await expect(bp.locator('a[href="/orders/' + detail.fulfilledOrderId + '"]')).toBeVisible();
    await checkUrl(bp, '/needs');
    await expect(bp.locator('#need-title')).toBeVisible();
    await expect(bp.getByRole('radio', { name: 'Đồ thanh lý' })).toHaveCount(0);
    console.log(
      'PASS gate OFF after real exposure: illustrated Need, budget, own order link and private image preserved; no new resale controls.'
    );
  } else if (!enabled) {
    await checkUrl(bp, '/needs');
    await expect(bp.locator('#need-title')).toBeVisible();
    await expect(bp.getByRole('radio', { name: 'Đồ thanh lý' })).toHaveCount(0);
    await publish('SERVICE');
    const bad = {
      type: 'PRODUCT',
      listingKind: 'RESALE',
      categoryId: catP,
      addressId: f.addressId,
      title: 'Rejected enhanced request',
      queryText: 'xe',
      description: 'Synthetic gate test',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      radiusMeters: 10000
    };
    const blocked = await call(buyer, '/api/v1/me/need-requests', 'POST', bad, {
      'Idempotency-Key': randomUUID()
    });
    assert.equal(blocked.status(), 503);
    console.log(
      'PASS real gate OFF, no enhanced controls, buyer-selected location/classification, simple service 201, enhanced write 503'
    );
    process.exitCode = 0;
  } else {
    await checkLogin(seller, f.sellerEmail, f.sellerPassword);
    await checkLogin(other, f.zeroReputationBuyerEmail, f.zeroReputationBuyerPassword);
    const std = await publish('PRODUCT');
    await publish('SERVICE');
    let n = await publish('RESALE', true);
    const stdBase = '/api/v1/merchants/' + f.merchantId + '/need-requests/' + std.id;
    const opts = (
      await ok(await call(seller, stdBase + '/eligible-items?locationId=' + f.locationId))
    ).items.filter(x => x.available);
    assert(opts.length >= 2);
    const rPath = '/api/v1/need-requests/' + std.id + '/responses';
    const newKey = () => ({ 'Idempotency-Key': randomUUID() });
    const q1 = await ok(
      await call(
        seller,
        rPath,
        'POST',
        { merchantLocationId: f.locationId, locationVariantIds: [opts[0].locationVariantId] },
        newKey()
      ),
      201
    );
    const makePreview = async (q, v) =>
      await ok(
        await call(buyer, '/api/v1/checkouts/preview', 'POST', {
          source: {
            type: 'NEED_REQUEST',
            needRequestId: std.id,
            needResponseItemId: q.items.find(i => i.locationVariantId === v).id
          },
          items: [{ locationVariantId: v, quantity: 1 }],
          fulfillmentMethod: 'PICKUP',
          paymentMethod: 'COD'
        })
      );
    const prv1 = await makePreview(q1, opts[0].locationVariantId);
    const q2 = await ok(
      await call(
        seller,
        rPath + '/' + q1.id,
        'PUT',
        { locationVariantIds: [opts[1].locationVariantId] },
        { 'If-Match': '"v' + q1.version + '"' }
      )
    );
    const expiredToken = async t => {
      const res = await call(
        buyer,
        '/api/v1/checkouts/commit',
        'POST',
        { checkoutToken: t },
        newKey()
      );
      assert([409, 422].includes(res.status()), 'old quote checkout status: ' + res.status());
    };
    await expiredToken(prv1.checkoutToken);
    const prv2 = await makePreview(q2, opts[1].locationVariantId);
    const wr = await ok(
      await call(seller, rPath + '/' + q1.id + '/withdraw', 'POST', undefined, newKey())
    );
    assert.equal(wr.status, 'WITHDRAWN');
    await expiredToken(prv2.checkoutToken);
    assert.equal(orderCount(std.id), '0');
    console.log('PASS real replaced and withdrawn quotes rejected stale previews; zero orders');
    await layout(bp, bp.getByTestId('need-card-' + n.id), 'composer');
    console.log(
      'PASS real buyer content, product/service/resale, optional quantity/date/budget/JPEG saved and list reloaded'
    );
    const imagePath = own(n.id) + '/images/0',
      mBase = '/api/v1/merchants/' + f.merchantId + '/need-requests/' + n.id,
      loc = '?locationId=' + f.locationId;
    const image = await call(buyer, imagePath);
    assert.equal(image.status(), 200);
    assert.equal(image.headers()['cache-control'], 'no-store');
    const b = await image.body();
    assert.equal(b[0], 255);
    assert.equal(b[1], 216);
    assert.equal((await call(other, imagePath)).status(), 404);
    assert([401, 403].includes((await call(guest, imagePath)).status()));
    assert.equal((await call(seller, mBase + '/images/0' + loc)).status(), 200);
    assert.equal(
      (await call(seller, mBase + '/images/0?locationId=' + randomUUID())).status(),
      404
    );
    const eligible = await ok(await call(seller, mBase + '/eligible-items' + loc));
    assert(eligible.items.length === 1 && eligible.items[0].locationVariantId === resaleOffer);
    const price = eligible.items[0].currentPrice.amount;
    const row = 'seller-quote-btn-' + n.id;
    await checkUrl(sp, '/seller/needs');
    await sp.getByTestId(row).click();
    const form = sp.getByTestId('seller-quote-form');
    await expect(form).toBeVisible();
    await layout(sp, form, 'seller', async () => {
      await sp.getByTestId(row).click();
    });
    const cb = form.getByRole('checkbox').first();
    await expect(cb).not.toBeChecked();
    await cb.check();
    let rq = sp.waitForResponse(
      r =>
        new URL(r.url()).pathname === '/api/v1/need-requests/' + n.id + '/responses' &&
        r.request().method() === 'POST'
    );
    await form.getByTestId('seller-quote-submit').click();
    const quote = await ok(await rq, 201);
    assert.equal(quote.merchantLocationId, f.locationId);
    assert.equal(quote.items[0].locationVariantId, resaleOffer);
    assert.equal(quote.items[0].priceAtResponse.amount, price);
    console.log(
      'PASS real private photos owner/matched seller only; submitted correct branch, kind, item and price'
    );
    await checkUrl(bp, '/needs/' + n.id);
    await expect(bp.getByRole('link', { name: 'Đặt theo báo giá' })).toBeVisible();
    const chat = bp.waitForResponse(
      r => new URL(r.url()).pathname === '/api/v1/chat/rooms' && r.request().method() === 'POST'
    );
    await bp.getByRole('button', { name: 'Nhắn cửa hàng' }).click();
    const cr = await chat;
    assert([200, 201].includes(cr.status()), 'Chat HTTP ' + cr.status());
    assert.deepEqual(cr.request().postDataJSON(), { topic: 'NEED', subjectId: quote.id });
    const room = await cr.json();
    assert(room.id || room.roomId);
    const roomId = room.id || room.roomId;
    await bp.waitForURL(u => u.pathname === '/messages' && u.searchParams.get('room') === roomId);
    async function msg(page, text) {
      const field = page.getByRole('textbox', { name: 'Tin nhắn', exact: true });
      await field.fill(text);
      const ret = page.waitForResponse(
        r =>
          new URL(r.url()).pathname === '/api/v1/chat/rooms/' + roomId + '/messages' &&
          r.request().method() === 'POST'
      );
      await page.getByRole('button', { name: 'Gửi', exact: true }).click();
      const answered = await ret;
      assert(
        [200, 201].includes(answered.status()),
        'local chat message status ' + answered.status()
      );
    }
    await msg(bp, 'Hỏi thêm tình trạng mặt hàng kiểm thử.');
    await checkUrl(sp, '/seller/messages?room=' + roomId);
    await expect(
      sp.getByText('Hỏi thêm tình trạng mặt hàng kiểm thử.', { exact: true }).last()
    ).toBeVisible();
    await msg(sp, 'Đã xác nhận tình trạng trong báo giá kiểm thử.');
    const msgs = await ok(await call(buyer, '/api/v1/chat/rooms/' + roomId + '/messages'));
    assert.equal(msgs.filter(m => m.kind === 'TEXT').length, 2);
    assert.deepEqual(
      msgs.map(m => m.seller),
      [false, true]
    );
    console.log(
      'PASS buyer and matched seller exchanged messages in the real private room keyed to response ID'
    );
    await checkUrl(bp, '/needs/' + n.id);
    await bp.getByRole('link', { name: 'Đặt theo báo giá' }).click();
    await expect(bp.locator('[data-checkout-group]')).toHaveCount(1, { timeout: 30000 });
    await bp.getByRole('radio', { name: /Tự đến lấy/ }).check();
    await expect(bp.getByTestId('checkout-commit-btn')).toBeEnabled({ timeout: 30000 });
    const commit = bp.waitForResponse(
      r =>
        new URL(r.url()).pathname === '/api/v1/checkouts/commit' && r.request().method() === 'POST'
    );
    await bp.getByTestId('checkout-commit-btn').click();
    const c = await commit;
    const result = await ok(c, 201);
    const key = c.request().headers()['idempotency-key'];
    assert(key);
    const exact = c.request().postDataJSON();
    await bp
      .waitForURL(u => !u.pathname.startsWith('/checkout') || u.pathname.includes('success'), {
        timeout: 12000
      })
      .catch(() => {});
    const replay = await bp.evaluate(
      async ({ exact, key }) => {
        for (let i = 0; i < 2; i++) {
          const t = await (
            await fetch('/api/v1/auth/csrf', { credentials: 'include', cache: 'no-store' })
          ).json();
          const r = await fetch('/api/v1/checkouts/commit', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': key,
              [t.headerName]: t.token
            },
            body: JSON.stringify(exact)
          });
          const val = await r.json();
          if (r.status !== 403 || val?.error?.code !== 'CSRF_INVALID' || i === 1)
            return { status: r.status, val };
        }
      },
      { exact, key }
    );
    assert(
      [200, 201].includes(replay.status),
      'Replay HTTP ' + replay.status + ' ' + replay.val?.error?.code
    );
    assert.deepEqual(replay.val, result);
    const id = result.orderId || result.id || result.order?.id;
    assert(id);
    const ownNeed = await ok(await call(buyer, own(n.id)));
    assert.equal(ownNeed.relatedOrders.length, 1);
    assert.equal(ownNeed.relatedOrders[0].id, id);
    assert.equal(ownNeed.relatedOrders[0].status, 'PENDING_CONFIRMATION');
    assert.equal((await call(other, own(n.id))).status(), 404);
    assert.equal(orderCount(n.id), '1');
    const od = await ok(await call(buyer, '/api/v1/orders/' + id));
    assert.equal(od.merchant.locationId, f.locationId);
    assert.equal(od.source, 'NEED_REQUEST');
    assert.equal(od.items[0].locationVariantId, resaleOffer);
    assert.equal(od.pricing.totalAmount, price);
    await checkUrl(bp, '/needs/' + n.id);
    await expect(bp.locator('a[href="/orders/' + id + '"]')).toBeVisible();
    await expect(bp.getByRole('link', { name: 'Đặt theo báo giá' })).toHaveCount(0);
    await layout(bp, bp.locator('a[href="/orders/' + id + '"]'), 'detail');
    console.log(
      'PASS real NEED pickup/COD and idempotent replay, exactly one order, pending order CTA and buyer-only relatedOrders'
    );
    await ok(
      await call(seller, '/api/v1/orders/' + id + '/confirm', 'POST', undefined, {
        'Idempotency-Key': randomUUID()
      })
    );
    const closed = await ok(await call(buyer, own(n.id)));
    assert.equal(closed.status, 'FULFILLED');
    assert.equal(closed.fulfilledOrderId, id);
    assert.equal(closed.relatedOrders[0].status, 'CONFIRMED');
    await checkUrl(bp, '/needs/' + n.id);
    await expect(bp.getByText('Đã chuyển thành giao dịch', { exact: true }).first()).toBeVisible();
    await expect(bp.getByRole('link', { name: 'Đặt theo báo giá' })).toHaveCount(0);
    console.log('PASS real seller confirmation fulfills same Need/order and closes quote CTA');
    assert.deepEqual(errors, []);
    assert.equal(created, 3);
    console.log(
      'PASS responsive 320/768/1440 x dark/light across buyer and seller; no page exceptions'
    );
  }
} finally {
  await browser.close();
}
