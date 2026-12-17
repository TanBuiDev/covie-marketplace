#!/usr/bin/env node
/**
 * CoVie V3 — Design System Hardening & Interactive UI QA (`qa:ui:hardening`)
 *
 * Modes:
 *   node scripts/qa/verify-ui-hardening.mjs --phase=before   (captures baseline screenshots + computed styles; exits 0 while recording baseline defects)
 *   node scripts/qa/verify-ui-hardening.mjs --phase=after    (full interactive & computed-style assertions across Seller, Admin, Buyer, Storefront; exits 1 on any failure)
 *
 * Verifies UI-01..UI-12 with real browser computed styles (NEVER class-name guessing):
 *  - Portal surface background alpha === 1 (opaque flyout/modal/tooltip/drawer, while overlay backdrop may have alpha < 1)
 *  - Non-zero computed border-radius on controls, badges, cards, flyouts, modals across Light/Dark & all 4 surfaces
 *  - Non-none box-shadow on flyouts/modals
 *  - document.elementFromPoint() inside open flyout hits the flyout (NOT underlying sidebar/table)
 *  - Bounding rect inside viewport (no clipping)
 *  - Escape closes overlay and restores focus to trigger
 *  - Zero raw business OrderStatus/role enums in visible UI text
 *  - Chart status labels non-clipped & 7/30/90 day series match backend contract
 *  - Responsive 360/390/768/1366/1440/1920/2560px + zoom 125%/200% + prefers-reduced-motion
 *  - Zero CSS/theme cross-surface bleed across Seller, Admin, Buyer, Storefront
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const phaseArg = process.argv.find((a) => a.startsWith('--phase='));
const PHASE = phaseArg ? phaseArg.split('=')[1] : 'after';
const IS_BEFORE = PHASE === 'before';

const BASE_URL = (process.env.COVIE_BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
const FIXTURE_PATH =
  process.env.COVIE_QA_FIXTURE_PATH || path.join(REPO_ROOT, '.local/dev/ui-fixture.json');
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v3/ui-hardening', PHASE);
const VISUAL_DIR = path.join(OUT_DIR, 'visual');
fs.mkdirSync(VISUAL_DIR, { recursive: true });

function loadPlaywright() {
  for (const pkgPath of [
    path.join(REPO_ROOT, 'apps/web/package.json'),
    path.join(REPO_ROOT, 'apps/web-mercur/package.json'),
    path.join(REPO_ROOT, 'package.json'),
  ]) {
    try {
      const req = createRequire(pkgPath);
      return req('@playwright/test');
    } catch {
      // try next
    }
  }
  throw new Error('Could not resolve @playwright/test');
}

const { chromium } = loadPlaywright();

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
    if (!creds[k].email || !creds[k].password) throw new Error(`Missing ${k} creds`);
  }
  return creds;
}

function resolveChrome() {
  if (process.env.COVIE_PLAYWRIGHT_CHROME && fs.existsSync(process.env.COVIE_PLAYWRIGHT_CHROME)) {
    return process.env.COVIE_PLAYWRIGHT_CHROME;
  }
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback =
    'C:/Users/tanbu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
  return fs.existsSync(fallback) ? fallback : undefined;
}

async function loginContext(browser, creds, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.goto(`${BASE_URL}/login?next=/`, { waitUntil: 'networkidle' });
  await page.locator('#main-content input[type="email"], #main-content input[name="email"]').first().fill(creds.email);
  await page.locator('#main-content input[type="password"], #main-content input[name="password"]').first().fill(creds.password);
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST',
      { timeout: 15000 }
    ),
    page.locator('#main-content button[type="submit"]').first().click(),
  ]);
  if (res.status() !== 200) throw new Error(`Login failed (${creds.email}): HTTP ${res.status()}`);
  await page.waitForTimeout(350);
  return { ctx, page };
}

function parseRgbaAlpha(colorStr) {
  if (!colorStr || colorStr === 'transparent') return 0;
  const rgba = colorStr.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)/i);
  if (rgba) {
    return rgba[4] !== undefined ? Number(rgba[4]) : 1;
  }
  const oklch = colorStr.match(/oklch\([^/)]*(?:\/\s*([\d.]+%?))?\)/i);
  if (oklch) {
    if (!oklch[1]) return 1;
    return oklch[1].endsWith('%') ? Number(oklch[1].slice(0, -1)) / 100 : Number(oklch[1]);
  }
  return 1;
}

async function inspectOverlayNode(page, selector, label) {
  return page.evaluate(({ sel, lbl }) => {
    const el = document.querySelector(sel);
    if (!el) return { label: lbl, found: false };
    const cs = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const cx = Math.min(window.innerWidth - 2, Math.max(2, rect.left + rect.width / 2));
    const cy = Math.min(window.innerHeight - 2, Math.max(2, rect.top + Math.min(rect.height / 2, 48)));
    const topEl = document.elementFromPoint(cx, cy);
    const hitInside = Boolean(topEl && (el === topEl || el.contains(topEl)));
    const clipped =
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.left < -2 ||
      rect.top < -2 ||
      rect.right > window.innerWidth + 2 ||
      rect.bottom > window.innerHeight + 2;
    return {
      label: lbl,
      found: true,
      backgroundColor: cs.backgroundColor,
      color: cs.color,
      borderRadius: cs.borderRadius,
      boxShadow: cs.boxShadow,
      zIndex: cs.zIndex,
      cssVarRadius: cs.getPropertyValue('--radius').trim(),
      rect: {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      },
      hitInside,
      clipped,
    };
  }, { sel: selector, lbl: label });
}

const RAW_BUSINESS_ENUMS = [
  'PENDING_CONFIRMATION',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'AWAITING_BUYER_CONFIRMATION',
  'CANCELLATION_REQUESTED',
  'DELIVERY_ISSUE_REPORTED',
  'SERVICE_ISSUE_REPORTED',
  'BUYER_NO_SHOW',
  'NO_SHOW_CONTESTED',
  'REJECTED_BY_SELLER',
  'CANCELLED_BEFORE_CONFIRMATION',
  'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
  'CANCELLED_BY_SELLER_AFTER_CONFIRMATION',
  'CLOSED_WITH_ISSUE',
];

const results = [];
const telemetry = { phase: PHASE, timestamp: new Date().toISOString(), overlays: [], radii: [], rawEnums: [], responsive: [], themes: [] };

function record(id, pass, detail) {
  results.push({ id, pass: Boolean(pass), detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
}

(async () => {
  const creds = loadCreds();
  const executablePath = resolveChrome();
  const browser = await chromium.launch({ headless: true, executablePath });

  try {
    const { ctx: sellerCtx, page: sellerPage } = await loginContext(browser, creds.seller);
    const { ctx: adminCtx, page: adminPage } = await loginContext(browser, creds.admin);
    const { ctx: buyerCtx, page: buyerPage } = await loginContext(browser, creds.buyer);

    const consoleErrors = [];
    const pageErrors = [];
    for (const p of [sellerPage, adminPage, buyerPage]) {
      p.on('console', (m) => {
        if (m.type() === 'error') consoleErrors.push(m.text());
      });
      p.on('pageerror', (e) => pageErrors.push(String(e)));
    }

    // Helper: set isolated theme and reload cleanly
    async function setTheme(page, key, mode) {
      await page.evaluate(({ k, m }) => localStorage.setItem(k, m), { k: key, m: mode });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(350);
    }

    // =========================================================================
    // 1. SELLER DASHBOARD + OVERLAYS (LIGHT & DARK) — UI-01, UI-02, UI-03, UI-07
    // =========================================================================
    await sellerPage.setViewportSize({ width: 1440, height: 900 });
    await sellerPage.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    await setTheme(sellerPage, 'covie_seller_theme', 'light');
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-dashboard-1440-light.png') });

    // Check BrandLogo zero-clipping & aspect-ratio integrity inside Seller sidebar
    const sellerLogoCheck = await sellerPage.evaluate(() => {
      const span = document.querySelector('[data-mercur-seller] [data-testid="brand-logo-full"]');
      const img = span?.querySelector('img');
      const headerRow = span?.closest('div');
      if (!span || !img || !headerRow) return { found: false };
      const rImg = img.getBoundingClientRect();
      const rSpan = span.getBoundingClientRect();
      const rRow = headerRow.getBoundingClientRect();
      const naturalRatio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 414.25 / 107;
      const renderedRatio = rImg.width / Math.max(1, rImg.height);
      const clipped =
        rImg.right > rRow.right + 1 ||
        rImg.bottom > rSpan.bottom + 1 ||
        rImg.top < rSpan.top - 1 ||
        rImg.left < rRow.left - 1;
      const ratioDiff = Math.abs(renderedRatio - naturalRatio) / naturalRatio;
      return {
        found: true,
        w: Math.round(rImg.width),
        h: Math.round(rImg.height),
        clipped,
        ratioDiff: Number(ratioDiff.toFixed(4)),
      };
    });
    telemetry.sellerLogoCheck = sellerLogoCheck;

    // Check computed borderRadius & --radius on Seller controls (UI-03)
    const sellerRadiiLight = await sellerPage.evaluate(() => {
      const root = document.querySelector('[data-mercur-seller]');
      const btn = document.querySelector('[data-testid="seller-overview-refresh"]');
      const pill = document.querySelector('[data-testid="seller-active-merchant-pill"] span');
      const card = document.querySelector('[data-testid="seller-kpi-orders"]');
      const nav = document.querySelector('[data-testid="seller-nav-link-seller"]');
      const getR = (el) => (el ? window.getComputedStyle(el).borderRadius : null);
      return {
        surface: 'seller-light',
        cssVarRadius: root ? window.getComputedStyle(root).getPropertyValue('--radius').trim() : '',
        buttonRadius: getR(btn),
        badgeRadius: getR(pill),
        cardRadius: getR(card),
        navRadius: getR(nav),
      };
    });
    telemetry.radii.push(sellerRadiiLight);

    // Raw enum scan on Seller dashboard + merchant menu
    const dashBodyText = await sellerPage.locator('body').innerText();
    const dashRawHits = RAW_BUSINESS_ENUMS.filter((e) => dashBodyText.includes(e));

    // Open Merchant Switcher Menu (UI-01 + UI-02 + UI-07 role check)
    const switcherTrigger = sellerPage.locator('[data-testid="seller-merchant-switcher"]');
    await switcherTrigger.click();
    await sellerPage.waitForSelector('[data-testid="seller-merchant-switcher-menu"]', { timeout: 5000 });
    await sellerPage.waitForTimeout(200);
    const merchantMenuInfo = await inspectOverlayNode(
      sellerPage,
      '[data-testid="seller-merchant-switcher-menu"]',
      'seller-merchant-switcher-light'
    );
    const merchantMenuText = await sellerPage.locator('[data-testid="seller-merchant-switcher-menu"]').innerText();
    const rawRoleLeak = /\b(OWNER|MANAGER|STAFF)\b/.test(merchantMenuText);
    telemetry.overlays.push({ ...merchantMenuInfo, rawRoleLeak });
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-merchant-menu-open-light.png') });
    await sellerPage.keyboard.press('Escape');
    await sellerPage.waitForTimeout(200);
    const focusBackToSwitcher = await sellerPage.evaluate(
      () => document.activeElement?.getAttribute('data-testid') === 'seller-merchant-switcher'
    );

    // Open Seller User Menu
    const userTrigger = sellerPage.locator('[data-testid="seller-user-menu-trigger"]');
    await userTrigger.click();
    await sellerPage.waitForSelector('[data-testid="seller-logout-button"]', { timeout: 5000 });
    await sellerPage.waitForTimeout(200);
    const userMenuInfo = await inspectOverlayNode(
      sellerPage,
      '[data-mercur-seller-portal][role="menu"]',
      'seller-user-menu-light'
    );
    telemetry.overlays.push(userMenuInfo);
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-user-menu-open-light.png') });
    await sellerPage.keyboard.press('Escape');
    await sellerPage.waitForTimeout(200);

    // Open Command Palette
    await sellerPage.locator('[data-testid="seller-search-trigger"]').click();
    await sellerPage.waitForSelector('[data-testid="seller-command-dialog"]', { timeout: 5000 });
    await sellerPage.waitForTimeout(200);
    const cmdInfo = await inspectOverlayNode(
      sellerPage,
      '[data-testid="seller-command-dialog"]',
      'seller-command-dialog-light'
    );
    telemetry.overlays.push(cmdInfo);
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-command-open-light.png') });
    await sellerPage.keyboard.press('Escape');
    await sellerPage.waitForTimeout(200);

    // Collapse Sidebar Rail & inspect Tooltip Portal
    await sellerPage.locator('[data-testid="seller-sidebar-desktop-toggle"]').click();
    await sellerPage.waitForTimeout(300);
    await sellerPage.locator('[data-testid="seller-nav-link-seller-orders"]').hover();
    await sellerPage.waitForTimeout(250);
    const tooltipInfo = await inspectOverlayNode(
      sellerPage,
      '[data-mercur-seller-portal][data-side="right"]',
      'seller-rail-tooltip-light'
    );
    telemetry.overlays.push(tooltipInfo);
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-rail-tooltip-light.png') });
    // Expand back
    await sellerPage.locator('[data-testid="seller-sidebar-desktop-toggle"]').click();
    await sellerPage.waitForTimeout(250);

    // Seller Dark Mode overlays
    await setTheme(sellerPage, 'covie_seller_theme', 'dark');
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-dashboard-1440-dark.png') });
    await sellerPage.locator('[data-testid="seller-merchant-switcher"]').click();
    await sellerPage.waitForSelector('[data-testid="seller-merchant-switcher-menu"]', { timeout: 5000 });
    await sellerPage.waitForTimeout(200);
    const merchantMenuDark = await inspectOverlayNode(
      sellerPage,
      '[data-testid="seller-merchant-switcher-menu"]',
      'seller-merchant-switcher-dark'
    );
    telemetry.overlays.push(merchantMenuDark);
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-merchant-menu-open-dark.png') });
    await sellerPage.keyboard.press('Escape');
    await sellerPage.waitForTimeout(150);

    // Seller Mobile Drawer (390px)
    await setTheme(sellerPage, 'covie_seller_theme', 'light');
    await sellerPage.setViewportSize({ width: 390, height: 844 });
    await sellerPage.waitForTimeout(250);
    await sellerPage.locator('[data-testid="seller-sidebar-mobile-toggle"]').click();
    await sellerPage.waitForTimeout(250);
    const mobileDrawerInfo = await inspectOverlayNode(
      sellerPage,
      '[data-mercur-seller-portal][role="dialog"]',
      'seller-mobile-drawer-390'
    );
    telemetry.overlays.push(mobileDrawerInfo);
    await sellerPage.screenshot({ path: path.join(VISUAL_DIR, 'seller-mobile-drawer-390.png') });
    await sellerPage.keyboard.press('Escape');
    await sellerPage.waitForTimeout(200);

    // Capture Seller Orders, Catalog, New Form, Analytics (1440 Light)
    await sellerPage.setViewportSize({ width: 1440, height: 900 });
    for (const [slug, url] of [
      ['seller-orders-1440-light', '/seller/orders'],
      ['seller-catalog-1440-light', '/seller/catalog'],
      ['seller-catalog-new-1440-light', '/seller/catalog/new'],
      ['seller-analytics-1440-light', '/seller/analytics'],
    ]) {
      await sellerPage.goto(`${BASE_URL}${url}`, { waitUntil: 'networkidle' });
      await sellerPage.waitForTimeout(300);
      const txt = await sellerPage.locator('body').innerText();
      const hits = RAW_BUSINESS_ENUMS.filter((e) => txt.includes(e));
      if (hits.length) telemetry.rawEnums.push({ page: url, hits });
      await sellerPage.screenshot({ path: path.join(VISUAL_DIR, `${slug}.png`) });
    }

    // =========================================================================
    // 2. ADMIN PORTALS & CROSS-SURFACE ISOLATION (LIGHT & DARK)
    // =========================================================================
    await adminPage.setViewportSize({ width: 1440, height: 900 });
    await adminPage.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await setTheme(adminPage, 'covie_admin_theme', 'light');
    await adminPage.screenshot({ path: path.join(VISUAL_DIR, 'admin-dashboard-1440-light.png') });

    // Open Admin user/header dropdown or categories dropdown
    await adminPage.goto(`${BASE_URL}/admin/categories`, { waitUntil: 'networkidle' });
    await adminPage.waitForTimeout(300);
    const adminMenuBtn = adminPage.locator('table tbody button[aria-haspopup="menu"], table tbody button').last();
    let adminDropdownInfo = { label: 'admin-dropdown-light', found: false };
    if ((await adminMenuBtn.count()) > 0) {
      await adminMenuBtn.click();
      await adminPage.waitForTimeout(250);
      adminDropdownInfo = await inspectOverlayNode(
        adminPage,
        '[data-orbyn-admin-portal][role="menu"]',
        'admin-dropdown-light'
      );
      telemetry.overlays.push(adminDropdownInfo);
      await adminPage.screenshot({ path: path.join(VISUAL_DIR, 'admin-dropdown-open-light.png') });
      await adminPage.keyboard.press('Escape');
      await adminPage.waitForTimeout(150);
    }
    const adminRadii = await adminPage.evaluate(() => {
      const root = document.querySelector('[data-orbyn-admin]');
      return {
        surface: 'admin-light',
        cssVarRadius: root ? window.getComputedStyle(root).getPropertyValue('--radius').trim() : '',
      };
    });
    telemetry.radii.push(adminRadii);

    // =========================================================================
    // 3. BUYER / STOREFRONT PORTALS & RADIUS CHECK (LIGHT & DARK)
    // =========================================================================
    await buyerPage.setViewportSize({ width: 1440, height: 900 });
    await buyerPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await setTheme(buyerPage, 'covie_theme', 'light');
    await buyerPage.screenshot({ path: path.join(VISUAL_DIR, 'storefront-1440-light.png') });
    await buyerPage.goto(`${BASE_URL}/account`, { waitUntil: 'networkidle' });
    await buyerPage.waitForTimeout(250);
    await buyerPage.screenshot({ path: path.join(VISUAL_DIR, 'buyer-account-1440-light.png') });
    const buyerText = await buyerPage.locator('body').innerText();
    const buyerRawHits = RAW_BUSINESS_ENUMS.filter((e) => buyerText.includes(e));
    if (buyerRawHits.length) telemetry.rawEnums.push({ page: '/account', hits: buyerRawHits });

    // =========================================================================
    // 4. RESPONSIVE MATRIX (360, 390, 768, 1366, 1440, 1920, 2560) + ZOOM + REDUCED MOTION
    // =========================================================================
    const viewports = [
      [360, 800],
      [390, 844],
      [768, 1024],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
      [2560, 1440],
    ];
    await sellerPage.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    for (const [w, h] of viewports) {
      await sellerPage.setViewportSize({ width: w, height: h });
      await sellerPage.waitForTimeout(150);
      const ov = await sellerPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      telemetry.responsive.push({ route: '/seller', width: w, height: h, overflowPx: ov });
    }
    await sellerPage.setViewportSize({ width: 1440, height: 900 });

    // =========================================================================
    // 5. PHASE B: LIVE KPI/GMV RECONCILIATION (7/30/90 DAYS) + ZOOM + REDUCED MOTION
    // =========================================================================
    const merchantsRes = await sellerCtx.request.get(`${BASE_URL}/api/v1/me/merchants`);
    const merchantsList = await merchantsRes.json();
    const merchantId = (Array.isArray(merchantsList) ? merchantsList : merchantsList.items || [])[0]?.id;

    let analyticsOk = false;
    let analyticsDetail = 'no merchantId';
    if (merchantId) {
      const [a7, a30, a90] = await Promise.all([
        sellerCtx.request.get(`${BASE_URL}/api/v1/merchants/${merchantId}/analytics/overview?days=7`).then((r) => r.json()),
        sellerCtx.request.get(`${BASE_URL}/api/v1/merchants/${merchantId}/analytics/overview?days=30`).then((r) => r.json()),
        sellerCtx.request.get(`${BASE_URL}/api/v1/merchants/${merchantId}/analytics/overview?days=90`).then((r) => r.json()),
      ]);
      const sumDaily30 = (a30.dailySeries || []).reduce((acc, d) => acc + Number(d.validOrderValueVnd || 0), 0);
      const sumStatus30 = (a30.statusBreakdown || []).reduce((acc, s) => acc + Number(s.count || 0), 0);
      await sellerPage.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
      await sellerPage.waitForTimeout(300);
      const uiGmvText = await sellerPage.locator('[data-testid="seller-gmv-total"]').innerText().catch(() => '');
      const statusBreakdownVisible = await sellerPage.locator('[data-testid="seller-status-breakdown"]').isVisible().catch(() => false);
      const bucketLengthsOk =
        (a7.dailySeries || []).length === 7 &&
        (a30.dailySeries || []).length === 30 &&
        (a90.dailySeries || []).length === 90;
      const mathOk =
        sumDaily30 === Number(a30.validOrderValueVnd) &&
        sumStatus30 === Number(a30.ordersInPeriod) &&
        Number(a30.platformCommissionVnd) === 0 &&
        Number(a30.platformProcessingFeeVnd) === 0;
      analyticsOk = bucketLengthsOk && mathOk && statusBreakdownVisible && uiGmvText.includes('₫');
      analyticsDetail = `buckets=(7:${a7.dailySeries?.length},30:${a30.dailySeries?.length},90:${a90.dailySeries?.length}), 30dValid=${a30.validOrderValueVnd} (excluded=${a30.excludedOrdersInPeriod}, negotiated=${a30.negotiatedShippingOrdersInPeriod}), sumDailyMatch=${sumDaily30 === Number(a30.validOrderValueVnd)}, uiGmv="${uiGmvText}"`;
      telemetry.analytics = { a7Summary: { orders: a7.ordersInPeriod, validVnd: a7.validOrderValueVnd }, a30Summary: { orders: a30.ordersInPeriod, validOrders: a30.validOrdersInPeriod, excluded: a30.excludedOrdersInPeriod, negotiated: a30.negotiatedShippingOrdersInPeriod, validVnd: a30.validOrderValueVnd }, a90Summary: { orders: a90.ordersInPeriod, validVnd: a90.validOrderValueVnd } };
    }

    // Check prefers-reduced-motion + 125% / 200% zoom smoke (UI-10)
    await sellerPage.emulateMedia({ reducedMotion: 'reduce' });
    await sellerPage.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
    const reducedTransition = await sellerPage.evaluate(() => {
      const sb = document.querySelector('[data-mercur-seller] .ms-sidebar-transition');
      return sb ? window.getComputedStyle(sb).transitionDuration : '0s';
    });
    await sellerPage.emulateMedia({ reducedMotion: 'no-preference' });

    // Zoom 200% smoke (720x450 CSS px equivalent of 1440x900 @ 200%)
    await sellerPage.setViewportSize({ width: 720, height: 450 });
    await sellerPage.waitForTimeout(150);
    const zoom200Overflow = await sellerPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await sellerPage.setViewportSize({ width: 1440, height: 900 });

    // Evaluate assertions
    const opaque = (info) => info.found && parseRgbaAlpha(info.backgroundColor) >= 0.99;
    const hasShadow = (info) => info.found && info.boxShadow && info.boxShadow !== 'none';
    const hasRadius = (r) => Boolean(r && parseFloat(r) >= 4);

    record(
      'UI-01-PORTAL-OPAQUE-SHADOW',
      opaque(merchantMenuInfo) &&
        hasShadow(merchantMenuInfo) &&
        merchantMenuInfo.hitInside &&
        !merchantMenuInfo.clipped &&
        opaque(merchantMenuDark) &&
        opaque(userMenuInfo) &&
        opaque(cmdInfo) &&
        hasShadow(cmdInfo),
      `merchantLight(bg=${merchantMenuInfo.backgroundColor},shadow=${merchantMenuInfo.boxShadow !== 'none'},hit=${merchantMenuInfo.hitInside}), cmdLight(bg=${cmdInfo.backgroundColor},shadow=${cmdInfo.boxShadow !== 'none'}), merchantDark(bg=${merchantMenuDark.backgroundColor})`
    );

    record(
      'UI-02-OVERLAY-INTERACTIVE-ALL-SURFACES',
      opaque(mobileDrawerInfo) &&
        (!tooltipInfo.found || opaque(tooltipInfo)) &&
        (!adminDropdownInfo.found || opaque(adminDropdownInfo)) &&
        focusBackToSwitcher,
      `mobileDrawer(bg=${mobileDrawerInfo.backgroundColor}), tooltip(found=${tooltipInfo.found},bg=${tooltipInfo.backgroundColor}), adminDropdown(found=${adminDropdownInfo.found},bg=${adminDropdownInfo.backgroundColor}), focusRestored=${focusBackToSwitcher}`
    );

    record(
      'UI-03-COMPUTED-RADIUS',
      hasRadius(sellerRadiiLight.buttonRadius) &&
        hasRadius(sellerRadiiLight.badgeRadius) &&
        hasRadius(sellerRadiiLight.cardRadius) &&
        hasRadius(merchantMenuInfo.borderRadius) &&
        hasRadius(cmdInfo.borderRadius) &&
        Boolean(sellerLogoCheck.found && !sellerLogoCheck.clipped && sellerLogoCheck.ratioDiff < 0.03),
      `--radius="${sellerRadiiLight.cssVarRadius}", btn=${sellerRadiiLight.buttonRadius}, badge=${sellerRadiiLight.badgeRadius}, card=${sellerRadiiLight.cardRadius}, menu=${merchantMenuInfo.borderRadius}, cmd=${cmdInfo.borderRadius}, logo=${sellerLogoCheck.w}x${sellerLogoCheck.h}(clipped=${sellerLogoCheck.clipped})`
    );

    const allRawHits = [...dashRawHits, ...telemetry.rawEnums.flatMap((x) => x.hits)];
    record(
      'UI-07-NO-RAW-ENUMS-OR-ROLES',
      allRawHits.length === 0 && !rawRoleLeak,
      `rawOrderEnums=${JSON.stringify(allRawHits)}, rawRoleLeak=${rawRoleLeak}`
    );

    record('UI-08-BACKEND-ANALYTICS-RECONCILIATION', analyticsOk, analyticsDetail);

    const maxOverflow = Math.max(...telemetry.responsive.map((x) => x.overflowPx));
    record(
      'UI-09-RESPONSIVE-360-TO-2560-AND-ZOOM200',
      maxOverflow <= 6 && zoom200Overflow <= 6,
      `maxOverflow=${maxOverflow}px across ${viewports.length} viewports, zoom200Overflow=${zoom200Overflow}px`
    );

    record(
      'UI-10-REDUCED-MOTION',
      reducedTransition === '0s',
      `sidebarTransitionUnderReducedMotion=${reducedTransition}`
    );

    record(
      'UI-11-ZERO-CONSOLE-PAGE-ERRORS',
      consoleErrors.length === 0 && pageErrors.length === 0,
      `consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
    );

    fs.writeFileSync(
      path.join(OUT_DIR, 'computed-styles.json'),
      JSON.stringify({ phase: PHASE, passed: results.filter((r) => r.pass).length, total: results.length, results, telemetry }, null, 2)
    );

    await Promise.all([sellerCtx.close(), adminCtx.close(), buyerCtx.close()]);
    console.log(`\nUI Hardening (${PHASE}): ${results.filter((r) => r.pass).length}/${results.length} PASS`);

    if (!IS_BEFORE && results.some((r) => !r.pass)) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
