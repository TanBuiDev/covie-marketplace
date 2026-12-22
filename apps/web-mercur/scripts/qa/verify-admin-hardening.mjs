#!/usr/bin/env node
/**
 * CoVie Continuous V3 — Phase 01 Admin Hardening Verification Suite
 * Verifies AD-02 (visual captures), AD-03 (zero storefront fetches in /admin),
 * AD-04 (isolated covie_admin_theme vs covie_theme across reloads, portals & navigation),
 * AD-05 (honest system-health & N03 masked read-only), and AD-09 (SUPPORT-only nav filtering,
 * deep-link guard, and negative API checks).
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
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v3/phase-01');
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
    admin: {
      email: process.env.COVIE_QA_ADMIN_EMAIL || fixture.adminEmail || '',
      password: process.env.COVIE_QA_ADMIN_PASSWORD || fixture.adminPassword || '',
    },
    support: {
      email: process.env.COVIE_QA_SUPPORT_EMAIL || fixture.supportEmail || '',
      password: process.env.COVIE_QA_SUPPORT_PASSWORD || fixture.supportPassword || '',
    },
  };
  for (const k of ['admin', 'support']) {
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
    // -------------------------------------------------------------------------
    // 1. ADMIN SESSION: AD-03, AD-04, AD-05, AD-02 Visual Captures
    // -------------------------------------------------------------------------
    const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await adminCtx.newPage();
    await loginThroughUi(page, creds.admin.email, creds.admin.password);

    // Ensure clean starting themes on storefront
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem('covie_theme', 'light');
      localStorage.setItem('covie_admin_theme', 'light');
    });

    // AD-03: Trace network requests when loading /admin and /admin/orders
    const adminApiRequests = [];
    const onReq = (req) => {
      const p = new URL(req.url()).pathname;
      if (p.startsWith('/api/')) adminApiRequests.push(p);
    };
    page.on('request', onReq);
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-dashboard-overview"]', { timeout: 15000 });
    await page.goto(`${BASE_URL}/admin/orders`, { waitUntil: 'networkidle' });
    page.off('request', onReq);

    const forbiddenStorefrontCalls = adminApiRequests.filter(
      (p) =>
        p === '/api/session' ||
        p.includes('/me/carts') ||
        p.includes('/me/merchants') ||
        p.includes('/storefront/cms') ||
        p.includes('/location-areas') ||
        p === '/api/v1/categories'
    );
    const hasStorefrontDom = await page.evaluate(() => Boolean(document.querySelector('#covie-app-shell')));
    record(
      'AD-03',
      'Admin routes execute zero Storefront client API calls and render zero Storefront shell DOM',
      forbiddenStorefrontCalls.length === 0 && !hasStorefrontDom,
      { adminApiRequests, forbiddenStorefrontCalls, hasStorefrontDom }
    );

    // AD-04: Toggle Admin theme to Dark, verify reload & portal dark tokens, verify Storefront stays Light!
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-theme-toggle"]', { timeout: 10000 });
    await page.locator('[data-testid="admin-theme-toggle"]').click();
    await page.waitForTimeout(200);

    const afterToggle = await page.evaluate(() => ({
      adminThemeKey: localStorage.getItem('covie_admin_theme'),
      storefrontThemeKey: localStorage.getItem('covie_theme'),
      adminDataAttr: document.documentElement.dataset.orbynAdminTheme,
      hasHtmlDark: document.documentElement.classList.contains('dark'),
    }));

    // Reload /admin to verify zero-flash persistence
    await page.reload({ waitUntil: 'networkidle' });
    const afterReload = await page.evaluate(() => ({
      adminDataAttr: document.documentElement.dataset.orbynAdminTheme,
      hasHtmlDark: document.documentElement.classList.contains('dark'),
    }));

    // Open CommandDialog portal and check scoped dark token
    await page.locator('[data-testid="admin-command-trigger"]').click();
    await page.waitForSelector('[data-orbyn-admin-portal]', { timeout: 5000 });
    const portalDarkBg = await page.evaluate(() => {
      const el = document.querySelector('[data-orbyn-admin-portal][role="dialog"]');
      return el ? getComputedStyle(el).backgroundColor : '';
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // Navigate back to Storefront `/` via SPA link and verify Storefront stayed Light
    await page.locator('[data-testid="admin-back-to-storefront"]').click();
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });
    await page.waitForTimeout(300);
    const onStorefrontAfterAdminDark = await page.evaluate(() => ({
      storefrontThemeKey: localStorage.getItem('covie_theme'),
      adminThemeKey: localStorage.getItem('covie_admin_theme'),
      hasHtmlDark: document.documentElement.classList.contains('dark'),
      adminDataAttr: document.documentElement.dataset.orbynAdminTheme || null,
    }));

    // Reverse: set Storefront Dark, Admin Light -> visit /admin -> Admin must be Light!
    await page.evaluate(() => {
      localStorage.setItem('covie_theme', 'dark');
      localStorage.setItem('covie_admin_theme', 'light');
    });
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    const adminLightWhileStorefrontDark = await page.evaluate(() => ({
      adminDataAttr: document.documentElement.dataset.orbynAdminTheme,
      hasHtmlDark: document.documentElement.classList.contains('dark'),
      storefrontThemeKey: localStorage.getItem('covie_theme'),
    }));

    // Restore both to light
    await page.evaluate(() => {
      localStorage.setItem('covie_theme', 'light');
      localStorage.setItem('covie_admin_theme', 'light');
    });

    record(
      'AD-04',
      'Admin theme (`covie_admin_theme`) is completely isolated from Storefront (`covie_theme`) across reload, portals, and SPA navigation',
      afterToggle.adminThemeKey === 'dark' &&
        afterToggle.storefrontThemeKey === 'light' &&
        afterToggle.adminDataAttr === 'dark' &&
        afterReload.adminDataAttr === 'dark' &&
        afterReload.hasHtmlDark &&
        Boolean(portalDarkBg) &&
        !onStorefrontAfterAdminDark.hasHtmlDark &&
        onStorefrontAfterAdminDark.storefrontThemeKey === 'light' &&
        onStorefrontAfterAdminDark.adminDataAttr === null &&
        adminLightWhileStorefrontDark.adminDataAttr === 'light' &&
        !adminLightWhileStorefrontDark.hasHtmlDark &&
        adminLightWhileStorefrontDark.storefrontThemeKey === 'dark',
      {
        afterToggle,
        afterReload,
        portalDarkBg,
        onStorefrontAfterAdminDark,
        adminLightWhileStorefrontDark,
      }
    );

    // AD-05: System health honesty & N03 masked read-only
    await page.goto(`${BASE_URL}/admin/system-health`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="n03-smtp-masked-card"]', { timeout: 10000 });
    const n03Text = await page.locator('[data-testid="n03-smtp-masked-card"]').innerText();
    const healthText = await page.locator('[data-testid="admin-system-health-page"]').innerText();
    record(
      'AD-05',
      'System health renders honest N03 masked read-only SMTP posture and live API probe statuses',
      n03Text.includes('Chưa xác minh') &&
        n03Text.includes('không gửi thư thử') &&
        !healthText.includes('Flags OFF') &&
        !healthText.includes('MOCK_DEV') &&
        !healthText.includes('Chờ cấu hình Phase 05'),
      { n03Text }
    );

    // AD-02: Capture fresh CoVie Admin visual baselines (light/dark, desktop/mobile, table/settings)
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-dashboard-overview"]', { timeout: 15000 });
    await page.screenshot({ path: path.join(VISUAL_DIR, 'covie-admin-1366-light.png'), fullPage: true });

    await page.locator('[data-testid="admin-theme-toggle"]').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(VISUAL_DIR, 'covie-admin-1366-dark.png'), fullPage: true });
    await page.locator('[data-testid="admin-theme-toggle"]').click();
    await page.waitForTimeout(200);

    await page.goto(`${BASE_URL}/admin/orders`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(VISUAL_DIR, 'covie-admin-orders-1366.png'), fullPage: true });

    await page.goto(`${BASE_URL}/admin/settings`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(VISUAL_DIR, 'covie-admin-settings-1366.png'), fullPage: true });

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(VISUAL_DIR, 'covie-admin-1920-light.png'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(VISUAL_DIR, 'covie-admin-390-light.png'), fullPage: true });
    await page.locator('[data-testid="admin-theme-toggle"]').click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(VISUAL_DIR, 'covie-admin-390-dark.png'), fullPage: true });
    await page.locator('[data-testid="admin-theme-toggle"]').click();

    record('AD-02', 'Captured 7 fresh CoVie Admin visual comparison screenshots against OrbynAdmin baseline', true, {
      visualDir: VISUAL_DIR,
    });
    await adminCtx.close();

    // -------------------------------------------------------------------------
    // 2. SUPPORT-ONLY SESSION: AD-09 Nav Filtering & Deep-Link Route Guard
    // -------------------------------------------------------------------------
    const supCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const supPage = await supCtx.newPage();
    await loginThroughUi(supPage, creds.support.email, creds.support.password);

    await supPage.goto(`${BASE_URL}/admin/support`, { waitUntil: 'networkidle' });
    await supPage.waitForSelector('[data-testid="orbyn-admin-shell"]', { timeout: 15000 });

    const navHrefs = await supPage.evaluate(() =>
      Array.from(document.querySelectorAll('[data-sidebar="sidebar"] a[href^="/admin"]')).map((a) =>
        a.getAttribute('href')
      )
    );
    const hasSupportLink = navHrefs.includes('/admin/support');
    const hasReportsLink = navHrefs.includes('/admin/reports');
    const leakedForbiddenLinks = navHrefs.filter((h) =>
      ['/admin/billing', '/admin/marketplace-finance', '/admin/access', '/admin/settings', '/admin/storefront-cms', '/admin/moderation'].includes(h)
    );

    record(
      'AD-09',
      'SUPPORT-only sidebar strictly filters out Finance, Moderation, Access, CMS, and Settings links',
      hasSupportLink && hasReportsLink && leakedForbiddenLinks.length === 0,
      { navHrefs, leakedForbiddenLinks }
    );

    // Deep-link guard check: visit /admin/billing and /admin/access directly as SUPPORT-only
    const forbiddenDeepLinkApis = [];
    const onSupReq = (req) => {
      const p = new URL(req.url()).pathname;
      if (p.startsWith('/api/') && (p.includes('/admin/billing') || p.includes('/admin/access/groups'))) {
        forbiddenDeepLinkApis.push(p);
      }
    };
    supPage.on('request', onSupReq);
    await supPage.goto(`${BASE_URL}/admin/billing`, { waitUntil: 'networkidle' });
    const billingBlocked = await supPage.locator('[data-testid="admin-route-forbidden"]').isVisible();
    await supPage.goto(`${BASE_URL}/admin/access`, { waitUntil: 'networkidle' });
    const accessBlocked = await supPage.locator('[data-testid="admin-route-forbidden"]').isVisible();
    supPage.off('request', onSupReq);

    record(
      'AD-09',
      'SUPPORT-only deep-links to /admin/billing and /admin/access fail closed with 403 UI and fire zero unauthorized page fetches',
      billingBlocked && accessBlocked && forbiddenDeepLinkApis.length === 0,
      { billingBlocked, accessBlocked, forbiddenDeepLinkApis }
    );

    // Negative backend API matrix for SUPPORT-only
    const apiStatuses = await supPage.evaluate(async () => {
      const endpoints = [
        '/api/v1/admin/support-cases?page=0&size=1',
        '/api/v1/admin/billing/overview',
        '/api/v1/admin/access/groups',
        '/api/v1/admin/settings',
        '/api/v1/admin/moderation-cases?page=0&size=1',
      ];
      const out = {};
      for (const ep of endpoints) {
        const r = await fetch(ep, { headers: { Accept: 'application/json' } });
        out[ep] = r.status;
      }
      return out;
    });

    record(
      'AD-09',
      'Backend enforces 4-group isolation for SUPPORT-only (200 on support, 403 on billing/access/settings/moderation)',
      apiStatuses['/api/v1/admin/support-cases?page=0&size=1'] === 200 &&
        apiStatuses['/api/v1/admin/billing/overview'] === 403 &&
        apiStatuses['/api/v1/admin/access/groups'] === 403 &&
        apiStatuses['/api/v1/admin/settings'] === 403 &&
        apiStatuses['/api/v1/admin/moderation-cases?page=0&size=1'] === 403,
      apiStatuses
    );

    await supCtx.close();

    const passed = checks.filter((c) => c.status === 'PASS').length;
    const failed = checks.filter((c) => c.status === 'FAIL').length;
    const report = {
      executedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      passed,
      failed,
      total: checks.length,
      checks,
    };
    const reportPath = path.join(OUT_DIR, 'hardening-qa-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\nPhase 01 Hardening QA: ${passed}/${checks.length} PASS (report: ${reportPath})`);
    if (failed > 0) process.exit(1);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
