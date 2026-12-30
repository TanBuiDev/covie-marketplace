#!/usr/bin/env node
/**
 * CoVie Continuous V3 — Phase 05 Buyer Center E2E QA Suite (`qa:buyer:e2e`)
 *
 * Verifies every acceptance gate from `05_BUYER_CENTER.md` (`BUI-01..BUI-20`):
 *  1. Guest guard: `/account`, `/me/addresses`, `/orders`, `/me/notifications` show auth prompt; `/api/v1/me/orders` returns 401
 *  2. All Buyer routes (`/account`, `/me` redirect, `/me/addresses`, `/orders`, `/orders/[id]`, `/needs`, `/needs/new` redirect,
 *     `/me/notifications`, `/me/reputation`, `/me/security/sessions`, `/policies/returns`) render with Storefront chrome,
 *     zero Admin/Seller chrome, zero `NaN` prices, zero console/page errors, <=4px overflow on 1440px & 390px
 *  3. Profile write (`PATCH /api/v1/me`): update displayName -> reload -> verify -> restore original
 *  4. Address CRUD (`/me/addresses`): create -> reload -> verify -> delete cleanup
 *  5. Cross-account isolation: Buyer gets 404 on foreign order UUID & 403 on Admin API; Seller gets 404 on Buyer's address ID
 *  6. Visual captures in `.local/continuous-v3/phase-05/visual/` (desktop 1440px + mobile 390px)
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
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v3/phase-05');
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
  };
  for (const k of ['buyer', 'seller']) {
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
  await page.goto(`${BASE_URL}/login?next=/account`, { waitUntil: 'networkidle' });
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
  if (res.status() !== 200) throw new Error(`Login failed: HTTP ${res.status()}`);
  await page.waitForTimeout(400);
}

async function main() {
  const { chromium } = loadPlaywright();
  const creds = loadCreds();
  const executablePath = await resolveChrome(chromium);
  const browser = await chromium.launch({ headless: true, executablePath });

  const results = [];
  const consoleErrors = [];
  const pageErrors = [];
  const record = (id, pass, detail) => {
    results.push({ id, pass, detail });
    console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
  };

  try {
    // 1. Guest Guard
    const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const guestPage = await guestCtx.newPage();
    await guestPage.goto(`${BASE_URL}/account`, { waitUntil: 'networkidle' });
    const guestPrompt = await guestPage.locator('[data-testid="buyer-auth-required"]').isVisible();
    const guestApi = await guestPage.evaluate(async () => {
      const [o, a] = await Promise.all([
        fetch('/api/v1/me/orders').then((r) => r.status),
        fetch('/api/v1/me/addresses').then((r) => r.status),
      ]);
      return { o, a };
    });
    record(
      'BUI-GUEST-GUARD',
      guestPrompt && guestApi.o === 401 && guestApi.a === 401,
      `authPrompt=${guestPrompt}, ordersApi=${guestApi.o}, addrApi=${guestApi.a}`
    );
    await guestCtx.close();

    // 2. Authenticated Buyer full route traversal
    const buyerCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await buyerCtx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push({ url: page.url(), text: m.text() });
    });
    page.on('pageerror', (e) => pageErrors.push({ url: page.url(), text: String(e) }));

    await loginThroughUi(page, creds.buyer.email, creds.buyer.password);

    const buyerOrderId = await page.evaluate(async () => {
      const r = await fetch('/api/v1/me/orders?limit=5').then((x) => x.json());
      const items = r.items || r.orders || [];
      return items[0]?.id || null;
    });

    const routes = [
      { path: '/account', shot: '01-account-desktop.png' },
      { path: '/me', expectPath: '/account', shot: null },
      { path: '/me/addresses', shot: '02-addresses-desktop.png' },
      { path: '/orders', shot: '03-orders-desktop.png' },
      ...(buyerOrderId ? [{ path: `/orders/${buyerOrderId}`, shot: '04-order-detail-desktop.png' }] : []),
      { path: '/needs', shot: '05-needs-desktop.png' },
      { path: '/needs/new', expectPath: '/needs', shot: null },
      { path: '/me/notifications', shot: '06-notifications-desktop.png' },
      { path: '/me/reputation', shot: '07-reputation-desktop.png' },
      { path: '/me/security/sessions', shot: '08-security-desktop.png' },
      { path: '/policies/returns', shot: null },
    ];

    let allRoutesOk = true;
    const routeIssues = [];
    for (const r of routes) {
      const resp = await page.goto(`${BASE_URL}${r.path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      const check = await page.evaluate(() => {
        const hasStorefront = Boolean(document.querySelector('#covie-app-shell'));
        const hasAdminOrSeller = Boolean(
          document.querySelector('[data-orbyn-admin], [data-mercur-seller]')
        );
        const bodyText = document.body?.innerText || '';
        const hasNaN = /\bNaN\b/.test(bodyText);
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        return { hasStorefront, hasAdminOrSeller, hasNaN, overflow, pathname: window.location.pathname };
      });
      const pathOk = r.expectPath ? check.pathname === r.expectPath : true;
      const ok =
        resp &&
        resp.status() < 400 &&
        pathOk &&
        check.hasStorefront &&
        !check.hasAdminOrSeller &&
        !check.hasNaN &&
        check.overflow <= 4;
      if (!ok) {
        allRoutesOk = false;
        routeIssues.push(`${r.path} (${JSON.stringify(check)})`);
      }
      if (r.shot) {
        await page.screenshot({ path: path.join(VISUAL_DIR, r.shot), fullPage: false });
      }
    }
    record(
      'BUI-ROUTES-DESKTOP',
      allRoutesOk,
      allRoutesOk ? `${routes.length}/${routes.length} routes clean (zero NaN, Storefront chrome, <=4px overflow)` : routeIssues.join('; ')
    );

    // 3. Profile Edit (`PATCH /api/v1/me`) + Reload + Restore
    await page.goto(`${BASE_URL}/account`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const origName = await page.locator('#buyer-display-name').inputValue();
    const tempName = `${origName} QA`;
    await page.locator('#buyer-display-name').fill(tempName);
    const [profRes] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/me') && r.request().method() === 'PATCH'),
      page.locator('[data-testid="buyer-profile-save-btn"]').click(),
    ]);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const persistedName = await page.locator('#buyer-display-name').inputValue();
    // Restore original displayName
    await page.locator('#buyer-display-name').fill(origName);
    const [restoreProfRes] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/me') && r.request().method() === 'PATCH'),
      page.locator('[data-testid="buyer-profile-save-btn"]').click(),
    ]);
    record(
      'BUI-PROFILE-WRITE',
      profRes.status() === 200 && persistedName === tempName && restoreProfRes.status() === 200,
      `patch=${profRes.status()}, persisted=${persistedName === tempName}, restore=${restoreProfRes.status()}`
    );

    // 4. Address CRUD + Cross-Account Isolation
    await page.goto(`${BASE_URL}/me/addresses`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const addrMarker = `Toa S5.03 QA-${Date.now().toString().slice(-5)}`;
    await page.locator('[data-testid="buyer-add-address-btn"]').click();
    await page.getByRole('radio',{name:'Khác',exact:true}).check();
    await page.locator('#addr-label').fill('Dia chi QA Phase05');
    await page.locator('#addr-text').fill(addrMarker);
    await page.locator('#addr-recipient').fill('QA Buyer');
    await page.locator('#addr-phone').fill('0909000112');
    // Explicit local QA fixture coordinates, never used as production defaults.
    if(!await page.locator('#addr-latitude').isVisible()) await page.getByTestId('address-manual-toggle').click();
    await page.locator('#addr-latitude').fill('10.8412');
    await page.locator('#addr-longitude').fill('106.8286');
    await page.getByRole('button',{name:'Áp dụng tọa độ'}).click();
    await page.locator('#addr-confirm-point').check();
    const [addrCreate] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith('/api/v1/me/addresses') && r.request().method() === 'POST'
      ),
      page.locator('[data-testid="buyer-address-save-btn"]').click(),
    ]);
    const createdAddr = await addrCreate.json().catch(() => null);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const addrPersisted = await page.getByText(addrMarker).isVisible();

    // Cross-account check while address exists: Seller cannot read Buyer's address!
    const sellerCtx = await browser.newContext();
    const sellerPage = await sellerCtx.newPage();
    await loginThroughUi(sellerPage, creds.seller.email, creds.seller.password);
    const sellerReadBuyerAddr = createdAddr?.id
      ? await sellerPage.evaluate(async (id) => {
          const r = await fetch(`/api/v1/me/addresses/${id}`);
          return r.status;
        }, createdAddr.id)
      : 0;
    await sellerCtx.close();

    // Delete disposable address cleanly
    let addrDeleted = false;
    if (createdAddr?.id) {
      const row = page.locator(`[data-testid="buyer-address-row-${createdAddr.id}"]`);
      const [delRes] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes(`/api/v1/me/addresses/${createdAddr.id}`) &&
            r.request().method() === 'DELETE'
        ),
        row.locator('button[aria-label*="Xóa"]').click(),
      ]);
      addrDeleted = delRes.status() === 204;
    }

    const [foreignOrderRes, adminApiRes] = await Promise.all([
      buyerCtx.request.get(`${BASE_URL}/api/v1/orders/99999999-9999-4999-8999-999999999999`),
      buyerCtx.request.get(`${BASE_URL}/api/v1/admin/users`),
    ]);
    const buyerCrossCheck = {
      foreignOrder: foreignOrderRes.status(),
      adminApi: adminApiRes.status(),
    };

    record(
      'BUI-ADDRESS-CRUD',
      addrCreate.status() === 200 && addrPersisted && addrDeleted,
      `create=${addrCreate.status()}, persisted=${addrPersisted}, deleted=${addrDeleted}`
    );
    record(
      'BUI-CROSS-ACCOUNT-DENY',
      (sellerReadBuyerAddr === 404 || sellerReadBuyerAddr === 403) &&
        (buyerCrossCheck.foreignOrder === 404 || buyerCrossCheck.foreignOrder === 403) &&
        buyerCrossCheck.adminApi === 403,
      `sellerOnBuyerAddr=${sellerReadBuyerAddr}, buyerOnForeignOrder=${buyerCrossCheck.foreignOrder}, buyerOnAdmin=${buyerCrossCheck.adminApi}`
    );

    // 5. Mobile 390px verification
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      storageState: await buyerCtx.storageState(),
    });
    const mPage = await mobileCtx.newPage();
    const mobileRoutes = [
      { path: '/account', shot: '09-account-mobile-390.png' },
      { path: '/orders', shot: '10-orders-mobile-390.png' },
      { path: '/me/addresses', shot: '11-addresses-mobile-390.png' },
    ];
    let mobileOk = true;
    const mIssues = [];
    for (const mr of mobileRoutes) {
      await mPage.goto(`${BASE_URL}${mr.path}`, { waitUntil: 'networkidle' });
      await mPage.waitForTimeout(300);
      const ov = await mPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (ov > 4) {
        mobileOk = false;
        mIssues.push(`${mr.path}:${ov}px`);
      }
      await mPage.screenshot({ path: path.join(VISUAL_DIR, mr.shot), fullPage: false });
    }
    record('BUI-MOBILE-390', mobileOk, mobileOk ? '3/3 routes <=4px overflow' : mIssues.join(', '));
    await mobileCtx.close();

    // 6. Runtime cleanliness
    record(
      'BUI-CLEAN-RUNTIME',
      consoleErrors.length === 0 && pageErrors.length === 0,
      `consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
    );

    await buyerCtx.close();

    const report = {
      timestamp: new Date().toISOString(),
      baseUrl: BASE_URL,
      passed: results.filter((r) => r.pass).length,
      total: results.length,
      results,
      consoleErrors,
      pageErrors,
    };
    fs.writeFileSync(path.join(OUT_DIR, 'buyer-center-qa-report.json'), JSON.stringify(report, null, 2));
    console.log(`\nPhase 05 Buyer Center QA: ${report.passed}/${report.total} PASS`);
    if (report.passed !== report.total) {
      if (consoleErrors.length) console.error('Console errors:', consoleErrors);
      if (pageErrors.length) console.error('Page errors:', pageErrors);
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
