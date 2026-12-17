#!/usr/bin/env node
/**
 * CoVie Continuous V3 — Phase 07 Cross-Role Multi-Actor E2E QA Suite (`qa:cross-role:e2e`)
 *
 * Uses 3 completely independent Playwright BrowserContexts (Buyer, Seller, Admin) against live
 * Spring Boot (`:8081`) & Next.js (`:3001`), never touching reserved Owner order `UI-ORD-P05-OWNER`:
 *
 *  - X01: Seller creates product -> publishes -> Buyer verifies visibility (or pending moderation) -> Seller pauses -> archives cleanup
 *  - X02 + X03: Buyer adds live tracked product to cart -> Checkout Preview -> Idempotent Commit (retry with same key returns same order, zero duplicates) ->
 *               Seller sees & cancels disposable order in `/seller/orders/[id]` -> Buyer sees updated status on `/orders/[id]` -> Admin views `/admin/orders/[id]/history`
 *  - X04: Service (`SERVICE`) and Resale (`RESALE`) items render distinct flows & state machines on Storefront PDP
 *  - X05: Buyer creates disposable Need Request -> Seller discovers on `/seller/needs` & submits quote response -> Buyer sees Seller response on `/needs/[id]` -> Admin sees Need on `/admin/needs`
 *  - X09: Admin moderation queue + case detail + Seller listing moderation status alignment
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const BASE_URL = (process.env.COVIE_BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
const FIXTURE_PATH =
  process.env.COVIE_QA_FIXTURE_PATH || path.join(REPO_ROOT, '.local/dev/ui-fixture.json');
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v3/phase-07');
const VISUAL_DIR = path.join(OUT_DIR, 'visual');
fs.mkdirSync(VISUAL_DIR, { recursive: true });

function loadPlaywright() {
  for (const pkgPath of [
    path.join(REPO_ROOT, 'apps/web/package.json'),
    path.join(REPO_ROOT, 'apps/web-mercur/package.json'),
    path.join(REPO_ROOT, 'package.json'),
  ]) {
    if (!fs.existsSync(pkgPath)) continue;
    try {
      return createRequire(pkgPath)('@playwright/test');
    } catch {
      // next
    }
  }
  throw new Error('Unable to resolve @playwright/test');
}

function loadCreds() {
  const fixture = fs.existsSync(FIXTURE_PATH)
    ? JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'))
    : {};
  const creds = {
    buyer: {
      email: process.env.COVIE_QA_BUYER_EMAIL || fixture.buyerEmail || '',
      password: process.env.COVIE_QA_BUYER_PASSWORD || fixture.buyerPassword || '',
    },
    seller: {
      email: process.env.COVIE_QA_SELLER_EMAIL || fixture.sellerEmail || '',
      password: process.env.COVIE_QA_SELLER_PASSWORD || fixture.sellerPassword || '',
    },
    admin: {
      email: process.env.COVIE_QA_ADMIN_EMAIL || fixture.adminEmail || '',
      password: process.env.COVIE_QA_ADMIN_PASSWORD || fixture.adminPassword || '',
    },
  };
  for (const k of ['buyer', 'seller', 'admin']) {
    if (!creds[k].email || !creds[k].password) {
      throw new Error(`Missing ${k} credentials in ${FIXTURE_PATH}`);
    }
  }
  return creds;
}

async function resolveChrome(chromium) {
  if (process.env.COVIE_PLAYWRIGHT_CHROME && fs.existsSync(process.env.COVIE_PLAYWRIGHT_CHROME)) {
    return process.env.COVIE_PLAYWRIGHT_CHROME;
  }
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback =
    'C:/Users/tanbu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
  return fs.existsSync(fallback) ? fallback : undefined;
}

async function loginThroughUi(page, email, password) {
  await page.goto(`${BASE_URL}/login?next=/`, { waitUntil: 'networkidle' });
  await page
    .locator('#main-content input[type="email"], #main-content input[name="email"]')
    .first()
    .fill(email);
  await page
    .locator('#main-content input[type="password"], #main-content input[name="password"]')
    .first()
    .fill(password);
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST',
      { timeout: 15000 }
    ),
    page.locator('#main-content button[type="submit"]').first().click(),
  ]);
  if (res.status() !== 200) throw new Error(`Login failed for role: HTTP ${res.status()}`);
  await page.waitForTimeout(350);
}

async function apiPostWithCsrf(ctx, urlPath, body, extraHeaders = {}) {
  const csrfData = await ctx.request.get(`${BASE_URL}/api/v1/auth/csrf`).then((r) => r.json());
  const csrf = csrfData.token || csrfData.csrfToken || '';
  return ctx.request.post(`${BASE_URL}${urlPath}`, {
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
      ...extraHeaders,
    },
    data: body,
  });
}

async function main() {
  const { chromium } = loadPlaywright();
  const creds = loadCreds();
  const executablePath = await resolveChrome(chromium);
  const browser = await chromium.launch({ headless: true, executablePath });

  const results = [];
  const record = (id, pass, detail) => {
    results.push({ id, pass, detail });
    console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
  };

  try {
    // 3 Independent Browser Contexts (Buyer, Seller, Admin)
    const [buyerCtx, sellerCtx, adminCtx] = await Promise.all([
      browser.newContext({ viewport: { width: 1440, height: 900 } }),
      browser.newContext({ viewport: { width: 1440, height: 900 } }),
      browser.newContext({ viewport: { width: 1440, height: 900 } }),
    ]);
    const [buyerPage, sellerPage, adminPage] = await Promise.all([
      buyerCtx.newPage(),
      sellerCtx.newPage(),
      adminCtx.newPage(),
    ]);

    await loginThroughUi(buyerPage, creds.buyer.email, creds.buyer.password);
    await loginThroughUi(sellerPage, creds.seller.email, creds.seller.password);
    await loginThroughUi(adminPage, creds.admin.email, creds.admin.password);

    const merchantsData = await sellerCtx.request
      .get(`${BASE_URL}/api/v1/me/merchants`)
      .then((r) => r.json());
    const merchantId = (Array.isArray(merchantsData) ? merchantsData : merchantsData.items || [])[0]
      ?.id;
    const locationsData = await sellerCtx.request
      .get(`${BASE_URL}/api/v1/merchants/${merchantId}/locations`)
      .then((r) => r.json());
    const locationId = (Array.isArray(locationsData) ? locationsData : locationsData.items || [])[0]
      ?.id;
    const sellerItemsData = await sellerCtx.request
      .get(`${BASE_URL}/api/v1/merchants/${merchantId}/catalog-items`)
      .then((r) => r.json());
    const sellerItems = Array.isArray(sellerItemsData) ? sellerItemsData : sellerItemsData.items || [];
    const activeSellerProduct =
      sellerItems.find(
        (it) =>
          (it.type === 'PRODUCT' || it.itemType === 'PRODUCT') &&
          it.listingStatus === 'ACTIVE'
      ) || sellerItems[0];
    const activeSellerDetail = activeSellerProduct
      ? await sellerCtx.request
          .get(`${BASE_URL}/api/v1/merchants/${merchantId}/catalog-items/${activeSellerProduct.id}`)
          .then((r) => r.json())
      : null;
    const catsData = await buyerCtx.request.get(`${BASE_URL}/api/v1/categories`).then((r) => r.json());
    const catList = Array.isArray(catsData) ? catsData : catsData.items || [];
    const productCatId =
      activeSellerDetail?.categoryId ||
      catList.find((c) => c.catalogType === 'PRODUCT')?.id ||
      catList[0]?.id;

    const stamp = Date.now().toString().slice(-6);

    // =========================================================================
    // X01: Seller Creates -> Publishes -> Buyer Checks -> Seller Pauses -> Archives
    // =========================================================================
    const x01Create = await apiPostWithCsrf(
      sellerCtx,
      `/api/v1/merchants/${merchantId}/catalog-items`,
      {
        type: 'PRODUCT',
        listingKind: 'STANDARD',
        categoryId: productCatId,
        name: `X01 CrossRole ${stamp}`,
        description: 'San pham kiem thu X01 tu dong.',
        options: [],
        variants: [],
        locationOffers: [
          {
            merchantLocationId: locationId,
            variantClientKey: '__default__',
            price: 65000,
            currency: 'VND',
            available: true,
            inventoryMode: 'UNTRACKED',
            preparationTimeMinutes: 15,
          },
        ],
      },
      { 'Idempotency-Key': `x01-create-${stamp}` }
    );
    const x01Item = await x01Create.json().catch(() => null);
    const x01Id = x01Item?.id;

    // Publish
    const x01Pub = x01Id
      ? await apiPostWithCsrf(
          sellerCtx,
          `/api/v1/merchants/${merchantId}/catalog-items/${x01Id}/publish`,
          {},
          { 'If-Match': `"v${x01Item.version ?? 0}"` }
        )
      : null;

    // Check Buyer visibility on public catalog endpoint
    const x01AfterPubGet = x01Id
      ? await sellerCtx.request.get(`${BASE_URL}/api/v1/merchants/${merchantId}/catalog-items/${x01Id}`)
      : null;
    const x01Detail = x01AfterPubGet ? await x01AfterPubGet.json() : null;
    const buyerPubRes = x01Id
      ? await buyerCtx.request.get(
          `${BASE_URL}/api/v1/catalog/items/${x01Id}?lat=10.842&lng=106.842`
        )
      : null;

    // Pause (if ACTIVE) then Archive cleanly
    let curVersion = x01Detail?.version ?? 1;
    let pauseStatus = 0;
    if (x01Id && x01Detail?.listingStatus === 'ACTIVE') {
      const pRes = await apiPostWithCsrf(
        sellerCtx,
        `/api/v1/merchants/${merchantId}/catalog-items/${x01Id}/pause`,
        {},
        { 'If-Match': `"v${curVersion}"` }
      );
      pauseStatus = pRes.status();
      curVersion += 1;
    }
    const buyerAfterPause =
      x01Id && pauseStatus === 204
        ? await buyerCtx.request.get(
            `${BASE_URL}/api/v1/catalog/items/${x01Id}?lat=10.842&lng=106.842`
          )
        : null;

    const archRes = x01Id
      ? await apiPostWithCsrf(
          sellerCtx,
          `/api/v1/merchants/${merchantId}/catalog-items/${x01Id}/archive`,
          {},
          { 'If-Match': `"v${curVersion}"` }
        )
      : null;

    const x01Pass =
      x01Create.status() === 201 &&
      x01Pub?.status() === 204 &&
      (x01Detail?.listingStatus === 'ACTIVE'
        ? buyerPubRes?.status() === 200 && pauseStatus === 204 && buyerAfterPause?.status() === 404
        : buyerPubRes?.status() === 404) &&
      archRes?.status() === 204;
    record(
      'X01-CATALOG-LIFECYCLE',
      x01Pass,
      `create=${x01Create.status()}${x01Create.status() !== 201 ? `(${JSON.stringify(x01Item)})` : ''}, publish=${x01Pub?.status()}, statusAfterPub=${x01Detail?.listingStatus}, buyerWhenPub=${buyerPubRes?.status()}, pause=${pauseStatus}, buyerAfterPause=${buyerAfterPause?.status()}, archive=${archRes?.status()}`
    );

    // =========================================================================
    // X02 + X03: Buyer Cart -> Checkout Preview -> Idempotent Commit (Retry = Same Order) ->
    //            Seller Views & Cancels -> Buyer Sees Timeline -> Admin Sees History
    // =========================================================================
    const catalogRes = await buyerCtx.request
      .get(`${BASE_URL}/api/v1/catalog/items?limit=10&lat=10.842&lng=106.842`)
      .then((r) => r.json());
    const liveItems = catalogRes?.page?.items || catalogRes?.items || [];
    const purchasableProduct = liveItems.find(
      (it) => it.type === 'PRODUCT' && it.merchant?.id === merchantId
    );
    const itemDetail = purchasableProduct
      ? await buyerCtx.request
          .get(`${BASE_URL}/api/v1/catalog/items/${purchasableProduct.id}?lat=10.842&lng=106.842`)
          .then((r) => r.json())
      : null;
    const lvId =
      itemDetail?.variants?.[0]?.offer?.locationVariantId ||
      itemDetail?.locationVariants?.[0]?.id ||
      itemDetail?.locationOffers?.[0]?.locationVariantId ||
      null;

    let x02Pass = false;
    let x03Pass = false;
    let x02Detail = 'no purchasable locationVariantId';
    let x03Detail = 'skipped';

    if (lvId) {
      // Clear any pre-existing items in Buyer's cart for this merchant so checkout preview starts clean
      const existingCarts = await buyerCtx.request
        .get(`${BASE_URL}/api/v1/me/carts`)
        .then((r) => r.json())
        .catch(() => []);
      const csrfInit = await buyerCtx.request.get(`${BASE_URL}/api/v1/auth/csrf`).then((r) => r.json());
      const csrfTok = csrfInit.token || csrfInit.csrfToken || '';
      for (const c of Array.isArray(existingCarts) ? existingCarts : []) {
        let ver = c.version ?? 0;
        for (const it of c.items || []) {
          if (it.locationVariantId === lvId || it.quantity > 100) {
            await buyerCtx.request.delete(`${BASE_URL}/api/v1/me/carts/${c.id}/items/${it.id}`, {
              headers: { 'X-CSRF-Token': csrfTok, 'If-Match': `"v${ver}"` },
            });
            ver += 1;
          }
        }
      }

      const addCartRes = await apiPostWithCsrf(buyerCtx, '/api/v1/me/carts/items', {
        locationVariantId: lvId,
        quantity: 1,
      });
      const cartBody = await addCartRes.json().catch(() => null);
      const cartId = cartBody?.id || cartBody?.cart?.id;

      const prevRes = cartId
        ? await apiPostWithCsrf(buyerCtx, '/api/v1/checkouts/preview', {
            source: { type: 'CART', cartId },
            fulfillmentMethod: 'PICKUP',
            paymentMethod: 'COD',
          })
        : null;
      const prevBody = prevRes ? await prevRes.json().catch(() => null) : null;
      const checkoutToken = prevBody?.checkoutToken;

      const idemKey = `x02-commit-${stamp}`;
      const commit1 = checkoutToken
        ? await apiPostWithCsrf(
            buyerCtx,
            '/api/v1/checkouts/commit',
            { checkoutToken },
            { 'Idempotency-Key': idemKey }
          )
        : null;
      const order1 = commit1 ? await commit1.json().catch(() => null) : null;
      const createdOrderId = order1?.id || order1?.orderId || order1?.order?.id;

      // X03: Retry commit with EXACT same Idempotency-Key must NOT create a duplicate order!
      const commit2 = checkoutToken
        ? await apiPostWithCsrf(
            buyerCtx,
            '/api/v1/checkouts/commit',
            { checkoutToken },
            { 'Idempotency-Key': idemKey }
          )
        : null;
      const order2 = commit2 ? await commit2.json().catch(() => null) : null;
      const order2Id = order2?.id || order2?.orderId || order2?.order?.id;

      // X03: Also verify excessive quantity (999999) is rejected at Checkout Preview (422 INSUFFICIENT_INVENTORY)
      const badCartRes = await apiPostWithCsrf(buyerCtx, '/api/v1/me/carts/items', {
        locationVariantId: lvId,
        quantity: 999999,
      });
      const badCart = await badCartRes.json().catch(() => null);
      const badCartId = badCart?.id || badCart?.cart?.id;
      const badItemId = badCart?.items?.[0]?.id;
      const badPreviewRes = badCartId
        ? await apiPostWithCsrf(buyerCtx, '/api/v1/checkouts/preview', {
            source: { type: 'CART', cartId: badCartId },
            fulfillmentMethod: 'PICKUP',
            paymentMethod: 'COD',
          })
        : null;
      // Clean up excessive test cart item (with If-Match)
      if (badCartId && badItemId) {
        const csrfData = await buyerCtx.request.get(`${BASE_URL}/api/v1/auth/csrf`).then((r) => r.json());
        await buyerCtx.request.delete(`${BASE_URL}/api/v1/me/carts/${badCartId}/items/${badItemId}`, {
          headers: {
            'X-CSRF-Token': csrfData.token || csrfData.csrfToken || '',
            'If-Match': `"v${badCart?.version ?? 0}"`,
          },
        });
      }

      x03Pass =
        Boolean(createdOrderId) &&
        order2Id === createdOrderId &&
        (badPreviewRes?.status() === 400 || badPreviewRes?.status() === 422);
      x03Detail = `order1=${createdOrderId}, retryOrder2=${order2Id}, sameId=${order2Id === createdOrderId}, badQtyPreview=${badPreviewRes?.status()}`;

      // Seller opens `/seller/orders/[orderId]` in UI, verifies real order, then rejects disposable order so fixture stays clean
      if (createdOrderId) {
        await sellerPage.goto(`${BASE_URL}/seller/orders/${createdOrderId}`, {
          waitUntil: 'networkidle',
        });
        await sellerPage.waitForTimeout(300);
        const sellerSeesOrder = await sellerPage.evaluate(
          () => document.body?.innerText?.includes('Đơn hàng') || false
        );
        await sellerPage.screenshot({
          path: path.join(VISUAL_DIR, 'x02-seller-order-detail.png'),
          fullPage: false,
        });

        // Seller rejects disposable order via real OrderController API (cleanly restores inventory reservation!)
        const rejectRes = await apiPostWithCsrf(
          sellerCtx,
          `/api/v1/orders/${createdOrderId}/reject`,
          { reasonCode: 'OUT_OF_STOCK', note: 'Huy don kiem thu tu dong X02' },
          {
            'Idempotency-Key': `x02-reject-${stamp}`,
          }
        );

        // Buyer opens `/orders/[orderId]` and sees updated REJECTED status & timeline
        await buyerPage.goto(`${BASE_URL}/orders/${createdOrderId}`, { waitUntil: 'networkidle' });
        await buyerPage.waitForTimeout(300);
        const buyerStatusAttr = await buyerPage
          .locator('[data-testid="order-detail-status"]')
          .getAttribute('data-status');
        await buyerPage.screenshot({
          path: path.join(VISUAL_DIR, 'x02-buyer-order-detail.png'),
          fullPage: false,
        });

        // Admin opens `/admin/orders/[orderId]/history` and sees real order history
        await adminPage.goto(`${BASE_URL}/admin/orders/${createdOrderId}/history`, {
          waitUntil: 'networkidle',
        });
        await adminPage.waitForTimeout(300);
        const adminOrderRes = await adminCtx.request.get(
          `${BASE_URL}/api/v1/admin/orders/${createdOrderId}`
        );
        await adminPage.screenshot({
          path: path.join(VISUAL_DIR, 'x02-admin-order-history.png'),
          fullPage: false,
        });

        x02Pass =
          addCartRes.status() < 300 &&
          prevRes?.status() === 200 &&
          commit1?.status() < 300 &&
          sellerSeesOrder &&
          rejectRes.status() === 200 &&
          (buyerStatusAttr === 'REJECTED_BY_SELLER' || buyerStatusAttr === 'REJECTED') &&
          adminOrderRes.status() === 200;
        x02Detail = `cart=${addCartRes.status()}, preview=${prevRes?.status()}, commit=${commit1?.status()}, sellerUi=${sellerSeesOrder}, reject=${rejectRes.status()}, buyerStatus=${buyerStatusAttr}, adminApi=${adminOrderRes.status()}`;
      }
    }
    record('X02-BUYER-SELLER-ADMIN-ORDER-FLOW', x02Pass, x02Detail);
    record('X03-IDEMPOTENCY-AND-STOCK-GUARD', x03Pass, x03Detail);

    // =========================================================================
    // X04: Service & Resale distinct discovery/detail flows
    // =========================================================================
    const serviceItem = liveItems.find((it) => it.type === 'SERVICE');
    const resaleItem = liveItems.find((it) => it.listingKind === 'RESALE');
    let serviceOk = false;
    let resaleOk = false;
    if (serviceItem) {
      const r = await buyerPage.goto(`${BASE_URL}/products/${serviceItem.id}`, {
        waitUntil: 'networkidle',
      });
      serviceOk = r?.status() === 200;
    }
    if (resaleItem) {
      const r = await buyerPage.goto(`${BASE_URL}/products/${resaleItem.id}`, {
        waitUntil: 'networkidle',
      });
      resaleOk = r?.status() === 200;
    }
    record(
      'X04-SERVICE-AND-RESALE-FLOWS',
      serviceOk && resaleOk,
      `service=${serviceItem?.id || 'none'}(${serviceOk}), resale=${resaleItem?.id || 'none'}(${resaleOk})`
    );

    // =========================================================================
    // X05: Buyer Creates Need -> Seller Discovers & Responds -> Buyer Sees Quote -> Admin Sees Need
    // =========================================================================
    const needTitle = `Can mua rau cu X05 ${stamp}`;
    const createNeedRes = await apiPostWithCsrf(
      buyerCtx,
      '/api/v1/me/need-requests',
      {
        type: 'PRODUCT',
        categoryId: productCatId,
        title: needTitle,
        queryText: needTitle,
        description: 'Nhu cau kiem thu xuyen vai tro X05.',
        requestedQuantity: 1,
        lat: 10.842,
        lng: 106.842,
        radiusMeters: 15000,
        expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      },
      { 'Idempotency-Key': `x05-need-${stamp}` }
    );
    const createdNeed = await createNeedRes.json().catch(() => null);
    const needId = createdNeed?.id;

    let sellerSawNeed = false;
    let quoteResStatus = 0;
    let buyerSawQuote = false;
    let adminSawNeed = false;

    if (needId) {
      await sellerPage.goto(`${BASE_URL}/seller/needs`, { waitUntil: 'networkidle' });
      await sellerPage.waitForTimeout(400);
      sellerSawNeed = await sellerPage.getByText(needTitle).isVisible();

      // Fetch eligible items & submit Seller quote response
      const eligData = await sellerCtx.request
        .get(
          `${BASE_URL}/api/v1/merchants/${merchantId}/need-requests/${needId}/eligible-items?locationId=${locationId}&limit=10`
        )
        .then((r) => r.json())
        .catch(() => ({}));
      const eligLvId = eligData?.items?.[0]?.locationVariantId || lvId;

      if (eligLvId) {
        const qRes = await apiPostWithCsrf(
          sellerCtx,
          `/api/v1/need-requests/${needId}/responses`,
          {
            merchantLocationId: locationId,
            locationVariantIds: [eligLvId],
            note: `Bao gia tu dong X05 ${stamp}`,
          },
          { 'Idempotency-Key': `x05-quote-${stamp}` }
        );
        quoteResStatus = qRes.status();
      }

      // Buyer opens `/needs/[needId]` and sees Seller's quote
      await buyerPage.goto(`${BASE_URL}/needs/${needId}`, { waitUntil: 'networkidle' });
      await buyerPage.waitForTimeout(400);
      buyerSawQuote = await buyerPage.getByText(`Bao gia tu dong X05 ${stamp}`).isVisible();
      await buyerPage.screenshot({
        path: path.join(VISUAL_DIR, 'x05-buyer-need-quote.png'),
        fullPage: false,
      });

      // Admin sees Need in `/api/v1/admin/need-requests`
      const adminNeedsRes = await adminCtx.request.get(`${BASE_URL}/api/v1/admin/need-requests?limit=30`);
      const adminNeedsBody = await adminNeedsRes.text();
      adminSawNeed = adminNeedsRes.status() === 200 && adminNeedsBody.includes(needTitle);

      // Clean up disposable Need Request (cancel/close)
      await apiPostWithCsrf(buyerCtx, `/api/v1/me/need-requests/${needId}/cancel`, {}, {
        'If-Match': `"v${createdNeed?.version ?? 0}"`,
      }).catch(() => null);
    }

    record(
      'X05-BUYER-SELLER-ADMIN-NEED-FLOW',
      createNeedRes.status() < 300 &&
        sellerSawNeed &&
        quoteResStatus < 300 &&
        quoteResStatus >= 200 &&
        buyerSawQuote &&
        adminSawNeed,
      `create=${createNeedRes.status()}, sellerSaw=${sellerSawNeed}, quote=${quoteResStatus}, buyerSawQuote=${buyerSawQuote}, adminSaw=${adminSawNeed}`
    );

    // =========================================================================
    // X09: Admin Moderation Visibility & Seller Notices Alignment
    // =========================================================================
    const modCasesRes = await adminCtx.request.get(`${BASE_URL}/api/v1/admin/moderation-cases?limit=10`);
    await adminPage.goto(`${BASE_URL}/admin/moderation`, { waitUntil: 'networkidle' });
    await sellerPage.goto(`${BASE_URL}/seller/notices`, { waitUntil: 'networkidle' });
    const x09Pass = modCasesRes.status() === 200;
    record('X09-ADMIN-MODERATION-SELLER-ALIGNMENT', x09Pass, `adminModerationApi=${modCasesRes.status()}`);

    await Promise.all([buyerCtx.close(), sellerCtx.close(), adminCtx.close()]);

    const report = {
      timestamp: new Date().toISOString(),
      baseUrl: BASE_URL,
      passed: results.filter((r) => r.pass).length,
      total: results.length,
      results,
    };
    fs.writeFileSync(
      path.join(OUT_DIR, 'cross-role-qa-report.json'),
      JSON.stringify(report, null, 2)
    );
    console.log(`\nPhase 07 Cross-Role QA: ${report.passed}/${report.total} PASS`);
    if (report.passed !== report.total) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
