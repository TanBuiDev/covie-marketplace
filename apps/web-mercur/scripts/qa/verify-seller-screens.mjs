#!/usr/bin/env node
/**
 * CoVie Continuous V3 — Phase 03 Full Seller UI Screens QA Suite
 *
 * Verifies every screen family and interactive contract from `03_SELLER_SCREENS.md`:
 *  - All 21 Seller routes (static + real dynamic [orderId], [itemId], [locationId] + aliases)
 *  - Legacy `/seller/[merchantId]/...` redirects preserve merchantId scope cleanly
 *  - Order click-through from `/seller` & `/seller/orders` opens `/seller/orders/[orderId]` (NOT Buyer `/orders/[id]`)
 *  - Location detail tabs (`general`, `delivery`, `shipping`, `hours`)
 *  - Isolated real write/read-back/delete test on `/seller/promotions` (disposable draft)
 *  - Zero console errors, zero page errors, zero Storefront chrome, zero horizontal overflow (1440px & 390px)
 *  - Visual captures in `.local/continuous-v3/phase-03/visual/` (light + dark + mobile)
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
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v3/phase-03');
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

function loadSellerCreds() {
  const fixture = fs.existsSync(FIXTURE_PATH)
    ? JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'))
    : {};
  const email = process.env.COVIE_QA_SELLER_EMAIL || fixture.sellerEmail || '';
  const password = process.env.COVIE_QA_SELLER_PASSWORD || fixture.sellerPassword || '';
  if (!email || !password) {
    throw new Error(`Missing seller credentials in ${FIXTURE_PATH}`);
  }
  return { email, password };
}

async function resolveChrome(chromium) {
  if (process.env.COVIE_PLAYWRIGHT_CHROME && fs.existsSync(process.env.COVIE_PLAYWRIGHT_CHROME)) {
    return process.env.COVIE_PLAYWRIGHT_CHROME;
  }
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback =
    'C:/Users/tanbu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
  if (fs.existsSync(fallback)) return fallback;
  return undefined;
}

async function loginSeller(page, creds) {
  await page.goto(`${BASE_URL}/login?next=/seller`, { waitUntil: 'networkidle' });
  await page
    .locator('#main-content input[type="email"], #main-content input[name="email"]')
    .first()
    .fill(creds.email);
  await page
    .locator('#main-content input[type="password"], #main-content input[name="password"]')
    .first()
    .fill(creds.password);
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST',
      { timeout: 15000 }
    ),
    page.locator('#main-content button[type="submit"]').first().click(),
  ]);
  if (res.status() !== 200) throw new Error(`Seller login failed: HTTP ${res.status()}`);
  await page.waitForTimeout(500);
  await page.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-mercur-seller]', { timeout: 15000 });
}

async function main() {
  const { chromium } = loadPlaywright();
  const creds = loadSellerCreds();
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
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push({ url: page.url(), text: msg.text() });
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push({ url: page.url(), text: String(err) });
    });

    await loginSeller(page, creds);

    // Discover real merchantId, orderId, itemId, locationId via authenticated API
    const ids = await page.evaluate(async () => {
      const mRes = await fetch('/api/v1/me/merchants').then((r) => r.json());
      const merchants = Array.isArray(mRes) ? mRes : mRes.items || [];
      const merchantId = merchants[0]?.id || null;
      if (!merchantId) return { merchantId: null };

      const [oRes, cRes, lRes] = await Promise.all([
        fetch(`/api/v1/merchants/${merchantId}/orders?limit=5`).then((r) => r.json()),
        fetch(`/api/v1/merchants/${merchantId}/catalog-items?limit=5`).then((r) => r.json()),
        fetch(`/api/v1/merchants/${merchantId}/locations`).then((r) => r.json()),
      ]);
      const orders = Array.isArray(oRes) ? oRes : oRes.items || [];
      const items = Array.isArray(cRes) ? cRes : cRes.items || [];
      const locs = Array.isArray(lRes) ? lRes : lRes.items || [];
      return {
        merchantId,
        orderId: orders[0]?.id || null,
        itemId: items[0]?.id || null,
        locationId: locs[0]?.id || null,
      };
    });

    record(
      'P3-DISCOVERY',
      Boolean(ids.merchantId && ids.orderId && ids.itemId && ids.locationId),
      `merchant=${Boolean(ids.merchantId)} order=${Boolean(ids.orderId)} item=${Boolean(ids.itemId)} location=${Boolean(ids.locationId)}`
    );

    const staticAndDynamicRoutes = [
      { id: 'overview', path: '/seller', shot: '01-overview-desktop-light.png' },
      { id: 'analytics', path: '/seller/analytics', shot: '02-analytics-desktop-light.png' },
      { id: 'orders', path: '/seller/orders', shot: '03-orders-desktop-light.png' },
      ...(ids.orderId
        ? [{ id: 'order-detail', path: `/seller/orders/${ids.orderId}`, shot: '04-order-detail-desktop-light.png' }]
        : []),
      { id: 'catalog', path: '/seller/catalog', shot: '05-catalog-desktop-light.png' },
      { id: 'catalog-new', path: '/seller/catalog/new', shot: '06-catalog-new-desktop-light.png' },
      ...(ids.itemId
        ? [{ id: 'catalog-detail', path: `/seller/catalog/${ids.itemId}`, shot: '07-catalog-detail-desktop-light.png' }]
        : []),
      { id: 'inventory', path: '/seller/inventory', shot: '08-inventory-desktop-light.png' },
      { id: 'locations', path: '/seller/locations', shot: '09-locations-desktop-light.png' },
      { id: 'locations-new', path: '/seller/locations/new', shot: null },
      ...(ids.locationId
        ? [
            {
              id: 'location-detail',
              path: `/seller/locations/${ids.locationId}`,
              shot: '10-location-detail-desktop-light.png',
            },
          ]
        : []),
      { id: 'needs', path: '/seller/needs', shot: '11-needs-desktop-light.png' },
      { id: 'support', path: '/seller/support', shot: '12-support-desktop-light.png' },
      { id: 'promotions', path: '/seller/promotions', shot: '13-promotions-desktop-light.png' },
      { id: 'ads', path: '/seller/ads', shot: '14-ads-desktop-light.png' },
      { id: 'billing', path: '/seller/billing', shot: '15-billing-desktop-light.png' },
      { id: 'billing-return', path: '/seller/billing/return', shot: null },
      { id: 'reputation', path: '/seller/reputation', shot: '16-reputation-desktop-light.png' },
      { id: 'notices', path: '/seller/notices', shot: null },
      { id: 'settings', path: '/seller/settings', shot: '17-settings-desktop-light.png' },
      { id: 'team', path: '/seller/team', shot: '18-team-desktop-light.png' },
      { id: 'settings-team-alias', path: '/seller/settings/team', shot: null },
    ];

    let allRoutesClean = true;
    const failedRoutes = [];

    for (const r of staticAndDynamicRoutes) {
      const resp = await page.goto(`${BASE_URL}${r.path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);
      const metrics = await page.evaluate(() => {
        const hasShell = Boolean(document.querySelector('[data-mercur-seller]'));
        const hasStorefrontChrome = Boolean(document.querySelector('#covie-app-shell'));
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const headingText = document.querySelector('h1')?.textContent?.trim() || '';
        return { hasShell, hasStorefrontChrome, overflow, headingText };
      });
      const ok =
        resp &&
        resp.status() < 400 &&
        metrics.hasShell &&
        !metrics.hasStorefrontChrome &&
        metrics.overflow <= 4 &&
        metrics.headingText.length > 0;
      if (!ok) {
        allRoutesClean = false;
        failedRoutes.push(`${r.path} (status=${resp?.status()}, shell=${metrics.hasShell}, overflow=${metrics.overflow}, h1="${metrics.headingText}")`);
      }
      if (r.shot) {
        await page.screenshot({ path: path.join(VISUAL_DIR, r.shot), fullPage: false });
      }
    }

    record(
      'P3-ALL-ROUTES-DESKTOP-LIGHT',
      allRoutesClean,
      allRoutesClean
        ? `${staticAndDynamicRoutes.length}/${staticAndDynamicRoutes.length} routes clean (shell=true, storefrontChrome=false, overflow<=4px)`
        : `Failed: ${failedRoutes.join('; ')}`
    );

    // Check Setup Checklist on /seller (S05)
    await page.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    const hasSetupChecklist = await page.locator('[data-testid="seller-setup-checklist"]').isVisible();
    record('P3-SETUP-CHECKLIST', hasSetupChecklist, `visible=${hasSetupChecklist}`);

    // Check Order link navigation from /seller/orders -> /seller/orders/[orderId] (never Buyer /orders/[id])
    await page.goto(`${BASE_URL}/seller/orders`, { waitUntil: 'networkidle' });
    const orderLink = page.locator('a[href^="/seller/orders/"]').first();
    const orderLinkCount = await orderLink.count();
    let orderNavOk = false;
    let finalOrderUrl = '';
    if (orderLinkCount > 0) {
      await orderLink.click();
      await page.waitForURL(/\/seller\/orders\/[^/]+/, { timeout: 10000 });
      await page.waitForLoadState('networkidle');
      finalOrderUrl = page.url();
      orderNavOk = finalOrderUrl.includes('/seller/orders/') && !finalOrderUrl.match(/^(?!.*\/seller).*\/orders\//);
    }
    record('P3-ORDER-DETAIL-NAV', orderNavOk, `url=${finalOrderUrl || 'no-link'}`);

    // Check Location Detail tabs (`general`, `delivery`, `shipping`, `hours`)
    if (ids.locationId) {
      await page.goto(`${BASE_URL}/seller/locations/${ids.locationId}`, { waitUntil: 'networkidle' });
      const tabs = ['delivery', 'shipping', 'hours', 'general'];
      let tabsOk = true;
      for (const tab of tabs) {
        const btn = page.locator(`button[data-tab="${tab}"]`);
        if ((await btn.count()) > 0) {
          await btn.click();
          await page.waitForTimeout(150);
        } else {
          tabsOk = false;
        }
      }
      record('P3-LOCATION-TABS', tabsOk, `checked tabs: ${tabs.join(', ')}`);
    }

    // Check Legacy URL Redirect parity (`/seller/[merchantId]/orders` and `/seller/[merchantId]/contacts`)
    if (ids.merchantId) {
      await page.goto(`${BASE_URL}/seller/${ids.merchantId}/orders`, { waitUntil: 'networkidle' });
      const ordersRedirectOk =
        page.url().includes('/seller/orders') && page.url().includes(`merchantId=${ids.merchantId}`);
      await page.goto(`${BASE_URL}/seller/${ids.merchantId}/contacts`, { waitUntil: 'networkidle' });
      const contactsRedirectOk =
        page.url().includes('/seller/settings') && page.url().includes(`merchantId=${ids.merchantId}`);
      record(
        'P3-LEGACY-REDIRECTS',
        ordersRedirectOk && contactsRedirectOk,
        `orders=${ordersRedirectOk}, contacts=${contactsRedirectOk}`
      );
    }

    // Isolated real write + read-back + cleanup test on /seller/promotions (disposable code)
    await page.goto(`${BASE_URL}/seller/promotions`, { waitUntil: 'networkidle' });
    const tempCode = `P3QA${Date.now().toString().slice(-5)}`;
    await page.fill('#promo-code', tempCode);
    await page.fill('#promo-title', 'Kiểm thử bản nháp Phase 03');
    await page.click('[data-testid="seller-promo-save-btn"]');
    await page.waitForTimeout(700);
    const createdVisible = await page.getByText(tempCode).isVisible();
    let deletedClean = false;
    if (createdVisible) {
      const row = page.locator('[data-testid="seller-promo-list"] > div', { hasText: tempCode }).first();
      await row.getByRole('button', { name: /Xóa/i }).click();
      await page.waitForTimeout(700);
      deletedClean = !(await page.getByText(tempCode).isVisible());
    }
    record(
      'P3-PROMO-WRITE-CLEANUP',
      createdVisible && deletedClean,
      `code=${tempCode}, created=${createdVisible}, cleaned=${deletedClean}`
    );

    // Dark Mode verification on key screen families
    await page.evaluate(() => {
      localStorage.setItem('covie_seller_theme', 'dark');
      document.documentElement.setAttribute('data-mercur-seller-theme', 'dark');
    });
    const darkChecks = [
      { path: '/seller/orders', shot: '19-orders-desktop-dark.png' },
      ...(ids.orderId ? [{ path: `/seller/orders/${ids.orderId}`, shot: '20-order-detail-desktop-dark.png' }] : []),
      { path: '/seller/catalog', shot: '21-catalog-desktop-dark.png' },
      { path: '/seller/support', shot: '22-support-desktop-dark.png' },
      { path: '/seller/analytics', shot: '23-analytics-desktop-dark.png' },
    ];
    let darkOk = true;
    for (const d of darkChecks) {
      await page.goto(`${BASE_URL}${d.path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      const theme = await page.evaluate(() =>
        document.documentElement.getAttribute('data-mercur-seller-theme')
      );
      if (theme !== 'dark') darkOk = false;
      await page.screenshot({ path: path.join(VISUAL_DIR, d.shot), fullPage: false });
    }
    record('P3-DARK-MODE-SCREENS', darkOk, `captured ${darkChecks.length} dark screenshots`);

    // Mobile 390px verification (light & dark)
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      storageState: await context.storageState(),
    });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    await mobilePage.evaluate(() => {
      localStorage.setItem('covie_seller_theme', 'light');
      document.documentElement.setAttribute('data-mercur-seller-theme', 'light');
    });

    const mobileRoutes = [
      { path: '/seller/orders', shot: '24-orders-mobile-390.png' },
      { path: '/seller/catalog', shot: '25-catalog-mobile-390.png' },
      { path: '/seller/support', shot: '26-support-mobile-390.png' },
      { path: '/seller/settings', shot: '27-settings-mobile-390.png' },
    ];
    let mobileOk = true;
    const mobileOverflows = [];
    for (const m of mobileRoutes) {
      await mobilePage.goto(`${BASE_URL}${m.path}`, { waitUntil: 'networkidle' });
      await mobilePage.waitForTimeout(300);
      const ov = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      if (ov > 6) {
        mobileOk = false;
        mobileOverflows.push(`${m.path}:${ov}px`);
      }
      await mobilePage.screenshot({ path: path.join(VISUAL_DIR, m.shot), fullPage: false });
    }
    record(
      'P3-MOBILE-390',
      mobileOk,
      mobileOk ? `${mobileRoutes.length}/${mobileRoutes.length} routes <=6px overflow` : mobileOverflows.join(', ')
    );
    await mobileCtx.close();

    // Runtime cleanliness
    record(
      'P3-CLEAN-RUNTIME',
      consoleErrors.length === 0 && pageErrors.length === 0,
      `consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
    );

    const report = {
      timestamp: new Date().toISOString(),
      baseUrl: BASE_URL,
      passed: results.filter((r) => r.pass).length,
      total: results.length,
      results,
      consoleErrors,
      pageErrors,
    };
    fs.writeFileSync(
      path.join(OUT_DIR, 'seller-screens-qa-report.json'),
      JSON.stringify(report, null, 2)
    );

    console.log(`\nPhase 03 Seller Screens QA: ${report.passed}/${report.total} PASS`);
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
