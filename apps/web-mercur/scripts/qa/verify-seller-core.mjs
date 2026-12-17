#!/usr/bin/env node
/**
 * CoVie Continuous V3 — Phase 02 Mercur Vendor Seller Core QA Suite
 *
 * Verifies every shell acceptance criterion from `02_SELLER_CORE.md`:
 *  1. Guest -> redirect /login?next=/seller (zero Seller DOM)
 *  2. Authenticated Buyer (no merchant) -> explicit No-Merchant onboarding state
 *  3. Seller full-viewport Mercur Vendor shell (`[data-mercur-seller]`):
 *     - Zero Storefront header/footer/cart (`#covie-app-shell`), zero OrbynAdmin leak
 *     - Public `/sellers/[id]` still renders Storefront chrome (no route collision)
 *     - `/seller/billing/return` preserves valid return handling inside Seller shell
 *     - Desktop sidebar rail collapses 220px -> 52px and persists across reload
 *     - Accent-insensitive Ctrl+K command palette ("don hang" -> `/seller/orders`)
 *     - Invalid `?merchantId=...` shows explicit notice & keeps authorized scope
 *     - Isolated `covie_seller_theme` Dark/Light toggle does not mutate Storefront `covie_theme`
 *     - Responsive zero horizontal overflow & visual captures across 390, 768, 1366 (light/dark/collapsed), 1920, 2560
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
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v3/phase-02');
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
  await page.goto(`${BASE_URL}/login?next=/`, { waitUntil: 'networkidle' });
  await page.locator('#main-content input[type="email"], #main-content input[name="email"]').first().fill(email);
  await page.locator('#main-content input[type="password"], #main-content input[name="password"]').first().fill(password);
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST', { timeout: 15000 }),
    page.locator('#main-content button[type="submit"]').first().click(),
  ]);
  if (res.status() !== 200) throw new Error(`Login failed: HTTP ${res.status()}`);
  await page.waitForTimeout(500);
}

const checks = [];
function record(id, name, ok, detail = {}) {
  checks.push({ id, name, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} :: ${name}`);
  if (!ok) console.error('  Detail:', JSON.stringify(detail));
}

async function main() {
  const { chromium } = loadPlaywright();
  const creds = loadCreds();
  const executablePath = await resolveChrome(chromium);
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  try {
    // 1. Guest access to /seller -> redirects to /login
    const guestCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const guestPage = await guestCtx.newPage();
    await guestPage.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    const guestPath = new URL(guestPage.url()).pathname;
    const guestHasShell = await guestPage.locator('[data-testid="mercur-seller-shell"]').isVisible().catch(() => false);
    record('SC-AUTH-GUEST', 'Unauthenticated guest visiting /seller is redirected to /login with zero Seller DOM', guestPath === '/login' && !guestHasShell, {
      guestPath,
      guestHasShell,
    });
    await guestCtx.close();

    // 2. Buyer with 0 merchants -> clean No-Merchant state
    const buyerCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const buyerPage = await buyerCtx.newPage();
    await loginThroughUi(buyerPage, creds.buyer.email, creds.buyer.password);
    await buyerPage.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    const noMerchantVisible = await buyerPage
      .locator('[data-testid="seller-no-merchant-state"]')
      .isVisible()
      .catch(() => false);
    record('SC-AUTH-NOMERCHANT', 'Buyer without merchant sees Mercur No-Merchant onboarding state', noMerchantVisible, {
      noMerchantVisible,
    });
    await buyerCtx.close();

    // 3. Authenticated Seller full verification
    const sellerCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await sellerCtx.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(String(e)));

    await loginThroughUi(page, creds.seller.email, creds.seller.password);

    // Initialize clean themes
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem('covie_theme', 'light');
      localStorage.setItem('covie_seller_theme', 'light');
    });

    await page.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="mercur-seller-shell"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="seller-overview-page"]', { timeout: 15000 });

    const shellIsolation = await page.evaluate(() => ({
      hasMercurSeller: Boolean(document.querySelector('[data-mercur-seller]')),
      hasStorefrontShell: Boolean(document.querySelector('#covie-app-shell')),
      hasOrbynAdmin: Boolean(document.querySelector('[data-orbyn-admin]')),
      sidebarWidth: Math.round(
        document.querySelector('[data-testid="mercur-seller-desktop-sidebar"]')?.getBoundingClientRect().width || 0
      ),
    }));

    record(
      'SC-SHELL',
      'Seller runs in full-viewport Mercur Vendor shell (220px rail) with zero Storefront/Admin chrome',
      shellIsolation.hasMercurSeller &&
        !shellIsolation.hasStorefrontShell &&
        !shellIsolation.hasOrbynAdmin &&
        shellIsolation.sidebarWidth === 220,
      shellIsolation
    );

    // Capture 1366 Light screenshot
    await page.screenshot({ path: path.join(VISUAL_DIR, 'seller-overview-1366-light.png'), fullPage: true });

    // Collapse sidebar rail 220px -> 52px and verify persistence across reload
    await page.locator('[data-testid="seller-sidebar-desktop-toggle"]').click();
    await page.waitForTimeout(300);
    const collapsedWidth = await page.evaluate(() =>
      Math.round(
        document.querySelector('[data-testid="mercur-seller-desktop-sidebar"]')?.getBoundingClientRect().width || 0
      )
    );
    await page.screenshot({ path: path.join(VISUAL_DIR, 'seller-overview-1366-collapsed.png'), fullPage: true });
    await page.reload({ waitUntil: 'networkidle' });
    const persistedCollapsedWidth = await page.evaluate(() =>
      Math.round(
        document.querySelector('[data-testid="mercur-seller-desktop-sidebar"]')?.getBoundingClientRect().width || 0
      )
    );
    // Re-expand
    await page.locator('[data-testid="seller-sidebar-desktop-toggle"]').click();
    await page.waitForTimeout(300);

    record(
      'SC-RAIL',
      'Desktop sidebar rail collapses smoothly to 52px and persists across reload',
      collapsedWidth === 52 && persistedCollapsedWidth === 52,
      { collapsedWidth, persistedCollapsedWidth }
    );

    // Command palette Ctrl+K accent-insensitive search ("don hang" -> /seller/orders)
    await page.locator('[data-testid="seller-search-trigger"]').click();
    await page.waitForSelector('[data-testid="seller-command-input"]', { timeout: 5000 });
    await page.locator('[data-testid="seller-command-input"]').fill('don hang');
    await page.locator('[data-testid="seller-cmd-item-orders"]').click();
    await page.waitForURL((u) => u.pathname === '/seller/orders', { timeout: 10000 });
    record('SC-CMDK', 'Command palette supports accent-insensitive Vietnamese search and navigation', true, {
      finalPath: new URL(page.url()).pathname,
    });

    // Invalid merchantId guard
    await page.goto(`${BASE_URL}/seller?merchantId=00000000-0000-0000-0000-000000000000`, {
      waitUntil: 'networkidle',
    });
    const invalidNoticeVisible = await page
      .locator('[data-testid="seller-invalid-scope-notice"]')
      .isVisible()
      .catch(() => false);
    record(
      'SC-SCOPE',
      'Invalid ?merchantId query displays explicit scope notice without breaking authorized merchant',
      invalidNoticeVisible,
      { invalidNoticeVisible }
    );

    // Isolated Seller theme Dark/Light vs Storefront
    await page.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    await page.locator('[data-testid="seller-theme-toggle"]').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(VISUAL_DIR, 'seller-overview-1366-dark.png'), fullPage: true });
    const sellerDarkState = await page.evaluate(() => ({
      sellerThemeKey: localStorage.getItem('covie_seller_theme'),
      storefrontThemeKey: localStorage.getItem('covie_theme'),
      sellerAttr: document.documentElement.dataset.mercurSellerTheme,
    }));
    await page.locator('[data-testid="seller-back-to-storefront"]').click();
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });
    await page.waitForTimeout(250);
    const storefrontAfterSellerDark = await page.evaluate(() => ({
      storefrontThemeKey: localStorage.getItem('covie_theme'),
      hasHtmlDark: document.documentElement.classList.contains('dark'),
      sellerAttr: document.documentElement.dataset.mercurSellerTheme || null,
    }));
    // Reset seller theme to light
    await page.evaluate(() => localStorage.setItem('covie_seller_theme', 'light'));

    record(
      'SC-THEME',
      'Seller theme (`covie_seller_theme`) is completely isolated from Storefront (`covie_theme`)',
      sellerDarkState.sellerThemeKey === 'dark' &&
        sellerDarkState.storefrontThemeKey === 'light' &&
        sellerDarkState.sellerAttr === 'dark' &&
        !storefrontAfterSellerDark.hasHtmlDark &&
        storefrontAfterSellerDark.sellerAttr === null,
      { sellerDarkState, storefrontAfterSellerDark }
    );

    // Verify /seller/billing/return works cleanly inside Seller shell
    const retResp = await page.goto(`${BASE_URL}/seller/billing/return?status=CANCELLED&cancel=true`, {
      waitUntil: 'networkidle',
    });
    const retVisible = await page.locator('[data-testid="seller-billing-return-card"]').isVisible();
    record('SC-BILLING-RETURN', '/seller/billing/return renders cleanly inside Mercur Seller shell', retResp?.status() === 200 && retVisible, {
      status: retResp?.status(),
      retVisible,
    });

    // Verify public /sellers/[id] does NOT match /seller layout (still renders Storefront chrome)
    const realMerchantId = await page.evaluate(async () => {
      const r = await fetch('/api/v1/me/merchants');
      const d = r.ok ? await r.json() : [];
      return Array.isArray(d) && d[0]?.id ? d[0].id : 'sample-check';
    });
    const pubShopResp = await page.goto(`${BASE_URL}/sellers/${realMerchantId}`, { waitUntil: 'networkidle' });
    const pubShopCheck = await page.evaluate(() => ({
      hasStorefrontShell: Boolean(document.querySelector('#covie-app-shell')),
      hasMercurSeller: Boolean(document.querySelector('[data-mercur-seller]')),
    }));
    record(
      'SC-PUBLIC-ISOLATION',
      'Public /sellers/[id] stays on Storefront shell and never mounts Mercur Seller shell',
      pubShopCheck.hasStorefrontShell && !pubShopCheck.hasMercurSeller,
      { status: pubShopResp?.status(), ...pubShopCheck }
    );

    // Responsive check + screenshots at 390, 768, 1920, 2560
    const viewports = [
      { name: '390-mobile', width: 390, height: 844, testDrawer: true },
      { name: '768-tablet', width: 768, height: 1024, testDrawer: false },
      { name: '1920-desktop', width: 1920, height: 1080, testDrawer: false },
      { name: '2560-wide', width: 2560, height: 1440, testDrawer: false },
    ];
    let responsiveOk = true;
    const responsiveResults = [];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="seller-overview-page"]', { timeout: 15000 });
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      await page.screenshot({
        path: path.join(VISUAL_DIR, `seller-overview-${vp.name}-light.png`),
        fullPage: false,
      });
      if (overflowPx > 1) responsiveOk = false;

      let drawerOpened = null;
      if (vp.testDrawer) {
        await page.locator('[data-testid="seller-sidebar-mobile-toggle"]').click();
        await page.waitForSelector('[data-testid="mercur-seller-mobile-drawer"]', { timeout: 5000 });
        drawerOpened = await page.locator('[data-testid="mercur-seller-mobile-drawer"]').isVisible();
        await page.screenshot({
          path: path.join(VISUAL_DIR, 'seller-overview-390-drawer.png'),
          fullPage: false,
        });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        if (!drawerOpened) responsiveOk = false;
      }
      responsiveResults.push({ viewport: vp.name, overflowPx, drawerOpened });
    }

    record(
      'SC-RESPONSIVE',
      'Zero horizontal overflow across 390/768/1920/2560px and working mobile Radix drawer + Escape',
      responsiveOk,
      { responsiveResults }
    );

    record(
      'SC-CLEAN-RUNTIME',
      'Zero uncaught console or page errors during Seller Core verification',
      consoleErrors.length === 0 && pageErrors.length === 0,
      { consoleErrors, pageErrors }
    );

    await sellerCtx.close();

    const passed = checks.filter((c) => c.status === 'PASS').length;
    const failed = checks.filter((c) => c.status === 'FAIL').length;
    const reportPath = path.join(OUT_DIR, 'seller-core-qa-report.json');
    fs.writeFileSync(
      reportPath,
      JSON.stringify({ executedAt: new Date().toISOString(), passed, failed, total: checks.length, checks }, null, 2),
      'utf8'
    );
    console.log(`\nPhase 02 Seller Core QA: ${passed}/${checks.length} PASS (report: ${reportPath})`);
    if (failed > 0) process.exit(1);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
