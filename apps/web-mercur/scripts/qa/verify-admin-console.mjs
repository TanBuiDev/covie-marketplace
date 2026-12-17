#!/usr/bin/env node
/**
 * CoVie Admin Console V2 — Reproducible, Secret-Free End-to-End QA Suite (Phases 01–04)
 *
 * Prerequisites:
 *   - CoVie Spring Boot API running on http://localhost:8081 (PostgreSQL 5433, Redis 6380, MinIO 9000)
 *   - CoVie apps/web-mercur running on http://localhost:3001 (`pnpm build && pnpm start -p 3001`)
 *   - Local credentials provided via environment variables OR local git-ignored fixture file
 *     `.local/dev/ui-fixture.json` (never committed).
 *
 * Environment variables (optional overrides):
 *   COVIE_BASE_URL              default: http://localhost:3001
 *   COVIE_QA_FIXTURE_PATH       default: <repo>/.local/dev/ui-fixture.json
 *   COVIE_QA_ADMIN_EMAIL / COVIE_QA_ADMIN_PASSWORD
 *   COVIE_QA_BUYER_EMAIL / COVIE_QA_BUYER_PASSWORD
 *   COVIE_QA_SELLER_EMAIL / COVIE_QA_SELLER_PASSWORD
 *   COVIE_QA_OUT_DIR            default: <repo>/.local/admin-console-v2/phase-04/review-fixes
 *   COVIE_PLAYWRIGHT_CHROME     optional path to Chromium executable
 *
 * Usage:
 *   node apps/web-mercur/scripts/qa/verify-admin-console.mjs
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
const OUT_DIR =
  process.env.COVIE_QA_OUT_DIR ||
  path.join(REPO_ROOT, '.local/admin-console-v2/phase-04/review-fixes');

fs.mkdirSync(OUT_DIR, { recursive: true });

// Load Playwright from workspace dependency without copying binaries
function loadPlaywright() {
  const candidates = [
    path.join(REPO_ROOT, 'apps/web/package.json'),
    path.join(REPO_ROOT, 'apps/web-mercur/package.json'),
    path.join(REPO_ROOT, 'package.json'),
  ];
  for (const pkgPath of candidates) {
    if (!fs.existsSync(pkgPath)) continue;
    try {
      const req = createRequire(pkgPath);
      return req('@playwright/test');
    } catch {
      // try next candidate
    }
  }
  throw new Error('Unable to resolve @playwright/test in workspace.');
}

function loadCredentials() {
  let fixture = {};
  if (fs.existsSync(FIXTURE_PATH)) {
    fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
  }

  const creds = {
    admin: {
      email: process.env.COVIE_QA_ADMIN_EMAIL || fixture.adminEmail || '',
      password: process.env.COVIE_QA_ADMIN_PASSWORD || fixture.adminPassword || '',
    },
    buyer: {
      email: process.env.COVIE_QA_BUYER_EMAIL || fixture.buyerEmail || '',
      password: process.env.COVIE_QA_BUYER_PASSWORD || fixture.buyerPassword || '',
    },
    seller: {
      email: process.env.COVIE_QA_SELLER_EMAIL || fixture.sellerEmail || '',
      password: process.env.COVIE_QA_SELLER_PASSWORD || fixture.sellerPassword || '',
    },
    fixtureOrderId: fixture.pendingProductOrderId || fixture.orderId || '',
  };

  for (const role of ['admin', 'buyer', 'seller']) {
    if (!creds[role].email || !creds[role].password) {
      throw new Error(
        `Missing credentials for ${role}. Provide env vars or populate ${FIXTURE_PATH}.`
      );
    }
  }
  return creds;
}

const STANDARD_ADMIN_ROUTES = [
  '/admin',
  '/admin/reports',
  '/admin/orders',
  '/admin/listings',
  '/admin/needs',
  '/admin/billing',
  '/admin/marketplace-finance',
  '/admin/merchants',
  '/admin/shops',
  '/admin/users',
  '/admin/moderation',
  '/admin/support',
  '/admin/ads',
  '/admin/storefront-cms',
  '/admin/categories',
  '/admin/zones',
  '/admin/access',
  '/admin/settings',
  '/admin/system-health',
  '/admin/audit',
];

const ALIAS_ADMIN_ROUTES = ['/admin/locations'];

const RBAC_REPRESENTATIVE_ROUTES = ['/admin', '/admin/orders', '/admin/settings', '/admin/users'];
const RBAC_REPRESENTATIVE_APIS = [
  '/api/v1/admin/analytics/overview?days=30',
  '/api/v1/admin/orders?limit=5',
  '/api/v1/admin/settings',
];

const results = [];
function record(suite, name, ok, detail = {}) {
  results.push({ suite, name, status: ok ? 'PASS' : 'FAIL', detail });
  const icon = ok ? 'PASS' : 'FAIL';
  console.log(`[${icon}] ${suite} :: ${name}`);
  if (!ok) {
    console.error('  Detail:', JSON.stringify(detail));
  }
}

async function loginThroughUi(page, email, password) {
  await page.goto(`${BASE_URL}/login?next=/`, { waitUntil: 'networkidle' });
  await page.locator('#main-content input[type="email"], #main-content input[name="email"]').first().fill(email);
  await page.locator('#main-content input[type="password"], #main-content input[name="password"]').first().fill(password);
  const [loginRes] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes('/api/v1/auth/login') && res.request().method() === 'POST',
      { timeout: 15000 }
    ),
    page.locator('#main-content button[type="submit"]').first().click(),
  ]);
  if (loginRes.status() !== 200) {
    throw new Error(`UI login failed with HTTP ${loginRes.status()}`);
  }
  await page.waitForTimeout(800);
}

async function resolveChromeExecutable(chromium) {
  if (process.env.COVIE_PLAYWRIGHT_CHROME && fs.existsSync(process.env.COVIE_PLAYWRIGHT_CHROME)) {
    return process.env.COVIE_PLAYWRIGHT_CHROME;
  }
  const defaultPath = chromium.executablePath();
  if (defaultPath && fs.existsSync(defaultPath)) {
    return defaultPath;
  }
  const fallback =
    'C:/Users/tanbu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
  if (fs.existsSync(fallback)) return fallback;
  return undefined;
}

async function main() {
  const { chromium } = loadPlaywright();
  const creds = loadCredentials();
  const executablePath = await resolveChromeExecutable(chromium);

  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const report = {
    executedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    suites: {},
    rbacMatrix: [],
    routeCoverage: {
      totalPageFilesExpected: 24,
      functionalChecks: [],
      performanceTimingsDirectRoutes: [],
      redirectRouteTiming: null,
    },
    writeVerification: null,
    screenshots: [],
  };

  try {
    // =========================================================================
    // ADMIN CONTEXT (Used for Suites A, B, C, E, F)
    // =========================================================================
    const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await adminCtx.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await loginThroughUi(page, creds.admin.email, creds.admin.password);

    // -------------------------------------------------------------------------
    // SUITE A: Dashboard Order Click Journey (Review Item 1)
    // -------------------------------------------------------------------------
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-dashboard-overview"]', { timeout: 15000 });

    const firstOrderLink = page.locator('[data-testid^="dashboard-order-link-"]').first();
    await firstOrderLink.waitFor({ state: 'visible', timeout: 10000 });
    const hrefAttr = await firstOrderLink.getAttribute('href');
    const clickedOrderCode = (await firstOrderLink.innerText()).trim();
    const orderIdMatch = hrefAttr?.match(/^\/admin\/orders\/([^/]+)\/history$/);

    record('SuiteA', 'Dashboard order link points to Admin history route', Boolean(orderIdMatch), {
      hrefAttr,
      clickedOrderCode,
    });

    await Promise.all([
      page.waitForURL((url) => url.pathname === hrefAttr, { timeout: 15000 }),
      firstOrderLink.click(),
    ]);
    await page.waitForSelector('[data-testid="order-history-code"]', { timeout: 15000 });
    const displayedCode = (
      await page.locator('[data-testid="order-history-code"]').innerText()
    ).trim();
    const eventCount = await page.locator('[data-testid="order-history-event-item"]').count();
    const finalHistoryUrl = new URL(page.url()).pathname;

    await page.screenshot({
      path: path.join(OUT_DIR, 'admin-order-history-clicked.png'),
      fullPage: true,
    });
    report.screenshots.push('admin-order-history-clicked.png');

    record(
      'SuiteA',
      'Clicking dashboard order opens matching Admin history with real events',
      finalHistoryUrl === hrefAttr && displayedCode === clickedOrderCode && eventCount >= 1,
      { finalHistoryUrl, expectedUrl: hrefAttr, clickedOrderCode, displayedCode, eventCount }
    );

    // -------------------------------------------------------------------------
    // SUITE B: KPI Presentation & Chart Scope (Review Item 2 — Populated & Empty)
    // -------------------------------------------------------------------------
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-ecosystem-health"]', { timeout: 15000 });

    const countOnlyTestIds = [
      'health-card-users',
      'health-card-orders',
      'health-card-needs',
      'health-card-moderation',
    ];
    const countOnlyDetails = {};
    let countOnlyOk = true;
    for (const tid of countOnlyTestIds) {
      const card = page.locator(`[data-testid="${tid}"]`);
      const text = (await card.innerText()).trim();
      const progressCount = await card.locator('[data-slot="progress"]').count();
      const hasPercent = text.includes('%');
      countOnlyDetails[tid] = { hasPercent, progressCount };
      if (hasPercent || progressCount > 0) countOnlyOk = false;
    }
    record(
      'SuiteB',
      'Count-only health metrics omit arbitrary percentages and progress bars',
      countOnlyOk,
      countOnlyDetails
    );

    const merchantHealthCard = page.locator('[data-testid="health-card-merchants"]');
    const merchantText = (await merchantHealthCard.innerText()).trim();
    const merchantProgressCount = await merchantHealthCard
      .locator('[data-slot="progress"]')
      .count();
    const merchantHasRatio = /\d+\s*\/\s*\d+/.test(merchantText) && /%/.test(merchantText);
    record(
      'SuiteB',
      'Active merchant ratio shows true numerator/denominator percentage when totalMerchants > 0',
      merchantHasRatio && merchantProgressCount === 1,
      { merchantHasRatio, merchantProgressCount }
    );

    // Switch range tabs (7d / 30d / 90d) and verify chart description updates
    await page.getByRole('tab', { name: '7 ngày' }).click();
    await page.waitForTimeout(400);
    const chartDesc7 = await page
      .locator('[data-testid="dashboard-daily-chart-card"]')
      .innerText();
    await page.getByRole('tab', { name: '30 ngày' }).click();
    await page.waitForTimeout(400);
    const chartDesc30 = await page
      .locator('[data-testid="dashboard-daily-chart-card"]')
      .innerText();
    const recentOrdersText = await page
      .locator('[data-testid="admin-dashboard-overview"]')
      .innerText();

    record(
      'SuiteB',
      'Transaction chart aligns with selected KPI range and distinguishes recent-orders sample',
      chartDesc7.includes('7 ngày') &&
        chartDesc30.includes('30 ngày') &&
        recentOrdersText.includes('10 đơn mới nhất toàn thời gian'),
      {
        has7dLabel: chartDesc7.includes('7 ngày'),
        has30dLabel: chartDesc30.includes('30 ngày'),
        distinguishesRecentOrdersSample: recentOrdersText.includes('10 đơn mới nhất toàn thời gian'),
      }
    );

    // Empty-state KPI verification via isolated route interception (test-only, no DB writes)
    const emptyPage = await adminCtx.newPage();
    await emptyPage.route('**/api/v1/admin/analytics/overview*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          rangeDays: 30,
          timezone: 'Asia/Ho_Chi_Minh',
          ordersCount: 0,
          gmvVnd: 0,
          totalUsers: 0,
          activeMerchants: 0,
          totalMerchants: 0,
          openModerationCases: 0,
          activeNeeds: 0,
          dailySeries: [],
          orderStatusBreakdown: [],
          recentOrders: [],
        }),
      });
    });
    await emptyPage.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await emptyPage.waitForSelector('[data-testid="merchant-ratio-empty"]', { timeout: 10000 });
    const emptyMerchantText = (
      await emptyPage.locator('[data-testid="merchant-ratio-empty"]').innerText()
    ).trim();
    const emptyMerchantProgress = await emptyPage
      .locator('[data-testid="health-card-merchants"] [data-slot="progress"]')
      .count();
    const emptyChartVisible = await emptyPage
      .locator('[data-testid="dashboard-daily-chart-empty"]')
      .isVisible();
    await emptyPage.close();

    record(
      'SuiteB',
      'Empty data state (totalMerchants=0) shows explicit no-data state without bogus percentage',
      emptyMerchantText.includes('Chưa có dữ liệu') &&
        emptyMerchantProgress === 0 &&
        emptyChartVisible,
      { emptyMerchantText, emptyMerchantProgress, emptyChartVisible }
    );

    // -------------------------------------------------------------------------
    // SUITE C: Real Isolated Write Verification (Category Create -> Edit -> Delete)
    // -------------------------------------------------------------------------
    const ts = Date.now().toString().slice(-6);
    const tempCatName = `QA Temp Category ${ts}`;
    const tempCatEdited = `QA Temp Edited ${ts}`;
    const tempCatSlug = `qa-temp-cat-${ts}`;

    await page.goto(`${BASE_URL}/admin/categories`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-categories-page"]', { timeout: 15000 });

    // Create
    await page.getByRole('button', { name: /Tạo danh mục/i }).click();
    await page.locator('#cat-name').fill(tempCatName);
    await page.locator('#cat-slug').fill(tempCatSlug);
    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/admin/categories') && res.request().method() === 'POST',
        { timeout: 15000 }
      ),
      page.locator('[role="dialog"] button[type="submit"]').click(),
    ]);
    const createStatus = createRes.status();
    await page.waitForTimeout(500);

    // Search for created category
    const searchInput = page.getByPlaceholder('Tìm theo tên danh mục...');
    await searchInput.fill(tempCatName);
    await page.waitForTimeout(400);
    const createdRowVisible = await page.getByText(tempCatName, { exact: true }).isVisible();

    // Edit
    await page.locator('button[aria-label="Thao tác danh mục"]').first().click();
    await page.getByRole('menuitem', { name: /Chỉnh sửa/i }).click();
    await page.locator('#cat-name').fill(tempCatEdited);
    const [editRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/admin/categories/') && res.request().method() === 'PUT',
        { timeout: 15000 }
      ),
      page.locator('[role="dialog"] button[type="submit"]').click(),
    ]);
    const editStatus = editRes.status();
    await page.waitForTimeout(500);

    await searchInput.fill(tempCatEdited);
    await page.waitForTimeout(400);
    const editedRowVisible = await page.getByText(tempCatEdited, { exact: true }).isVisible();

    // Delete (Cleanup)
    await page.locator('button[aria-label="Thao tác danh mục"]').first().click();
    await page.getByRole('menuitem', { name: /Xóa danh mục/i }).click();
    const [deleteRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/admin/categories/') && res.request().method() === 'DELETE',
        { timeout: 15000 }
      ),
      page.locator('[role="alertdialog"] button', { hasText: /Xóa danh mục/i }).click(),
    ]);
    const deleteStatus = deleteRes.status();
    await page.waitForTimeout(500);
    const deletedStillVisible = await page.getByText(tempCatEdited, { exact: true }).isVisible();

    report.writeVerification = {
      entity: 'AdminCategory',
      slug: tempCatSlug,
      createStatus,
      createdRowVisible,
      editStatus,
      editedRowVisible,
      deleteStatus,
      cleanupVerified: !deletedStillVisible,
    };

    record(
      'SuiteC',
      'Isolated Category Create -> Edit -> Delete succeeds on live API and cleans up cleanly',
      (createStatus === 201 || createStatus === 200) &&
        createdRowVisible &&
        editStatus === 200 &&
        editedRowVisible &&
        (deleteStatus === 204 || deleteStatus === 200) &&
        !deletedStillVisible,
      report.writeVerification
    );

    // Verify Audit Log page loads live entries
    await page.goto(`${BASE_URL}/admin/audit`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-audit-page"]', { timeout: 15000 });
    const auditRows = await page.locator('table tbody tr').count();
    record('SuiteC', 'Audit log renders live entries', auditRows >= 1, { auditRows });

    // -------------------------------------------------------------------------
    // SUITE E: All 24 Admin Routes Functional Coverage + Separate Perf Timings
    // -------------------------------------------------------------------------
    // Fetch live valid orderId and moderation caseId from real APIs
    const liveIds = await page.evaluate(async () => {
      const ordersRes = await fetch('/api/v1/admin/orders?page=0&size=5');
      const ordersData = ordersRes.ok ? await ordersRes.json() : null;
      const orderList = ordersData?.items || ordersData?.content || (Array.isArray(ordersData) ? ordersData : []);
      const orderId = orderList[0]?.id || '';

      const casesRes = await fetch('/api/v1/admin/moderation-cases?page=0&size=5');
      const casesData = casesRes.ok ? await casesRes.json() : null;
      const caseList = casesData?.content || casesData?.items || (Array.isArray(casesData) ? casesData : []);
      const caseId = caseList[0]?.id || '';

      return { orderId, caseId };
    });

    const targetOrderId = liveIds.orderId || creds.fixtureOrderId;
    const targetCaseId = liveIds.caseId;

    record(
      'SuiteE',
      'Resolved live fixture IDs for dynamic order & moderation routes',
      Boolean(targetOrderId) && Boolean(targetCaseId),
      { hasOrderId: Boolean(targetOrderId), hasCaseId: Boolean(targetCaseId) }
    );

    const directRoutes = [
      ...STANDARD_ADMIN_ROUTES.map((r) => ({ route: r, kind: 'standard' })),
      ...ALIAS_ADMIN_ROUTES.map((r) => ({ route: r, kind: 'alias' })),
      { route: `/admin/orders/${targetOrderId}/history`, kind: 'dynamic_detail' },
      { route: `/admin/moderation/${targetCaseId}`, kind: 'dynamic_detail' },
    ];

    let all24Ok = true;
    const routeFailures = [];

    for (const entry of directRoutes) {
      const routeConsoleErrors = [];
      const routeHttpErrors = [];
      const onConsole = (m) => {
        if (m.type() === 'error') routeConsoleErrors.push(m.text());
      };
      const onResp = (r) => {
        if (r.status() >= 400 && !r.url().includes('favicon')) {
          routeHttpErrors.push(`${r.status()} ${new URL(r.url()).pathname}`);
        }
      };
      page.on('console', onConsole);
      page.on('response', onResp);

      const t0 = Date.now();
      const resp = await page.goto(`${BASE_URL}${entry.route}`, { waitUntil: 'networkidle' });
      const loadMs = Date.now() - t0;

      page.off('console', onConsole);
      page.off('response', onResp);

      const finalPath = new URL(page.url()).pathname;
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      const status = resp?.status() ?? 0;
      const ok =
        status === 200 &&
        finalPath === entry.route &&
        routeConsoleErrors.length === 0 &&
        routeHttpErrors.length === 0 &&
        overflowPx <= 1;

      if (!ok) {
        all24Ok = false;
        routeFailures.push({
          route: entry.route,
          status,
          finalPath,
          overflowPx,
          routeConsoleErrors,
          routeHttpErrors,
        });
      }

      report.routeCoverage.functionalChecks.push({
        route: entry.route,
        kind: entry.kind,
        httpStatus: status,
        finalPath,
        overflowPx,
        consoleErrors: routeConsoleErrors.length,
        httpErrors: routeHttpErrors.length,
        ok,
      });
      report.routeCoverage.performanceTimingsDirectRoutes.push({
        route: entry.route,
        kind: entry.kind,
        loadMs,
      });

      if (entry.route.startsWith('/admin/moderation/')) {
        await page
          .waitForSelector('[data-testid="moderation-case-target-id"]', { timeout: 10000 })
          .catch(() => {});
        const targetText = (
          await page
            .locator('[data-testid="moderation-case-target-id"]')
            .innerText()
            .catch(() => '')
        ).trim();
        record(
          'SuiteE',
          'Moderation case detail route renders real case metadata from backend',
          Boolean(targetText) && targetText !== '—',
          { route: entry.route, hasTargetId: Boolean(targetText && targetText !== '—') }
        );
        await page.screenshot({
          path: path.join(OUT_DIR, 'admin-moderation-case-detail.png'),
          fullPage: true,
        });
        report.screenshots.push('admin-moderation-case-detail.png');
      }
    }

    // Test the 24th page.tsx: /admin/orders/[orderId] server redirect -> /history
    const redirectRoute = `/admin/orders/${targetOrderId}`;
    const expectedRedirectTarget = `/admin/orders/${targetOrderId}/history`;
    const r0 = Date.now();
    const redResp = await page.goto(`${BASE_URL}${redirectRoute}`, { waitUntil: 'networkidle' });
    const redirectMs = Date.now() - r0;
    const redFinalPath = new URL(page.url()).pathname;
    const redirectOk = redResp?.status() === 200 && redFinalPath === expectedRedirectTarget;

    if (!redirectOk) {
      all24Ok = false;
      routeFailures.push({
        route: redirectRoute,
        status: redResp?.status() ?? 0,
        finalPath: redFinalPath,
        expectedRedirectTarget,
      });
    }

    report.routeCoverage.functionalChecks.push({
      route: redirectRoute,
      kind: 'redirect',
      httpStatus: redResp?.status() ?? 0,
      finalPath: redFinalPath,
      expectedTarget: expectedRedirectTarget,
      ok: redirectOk,
    });
    report.routeCoverage.redirectRouteTiming = {
      route: redirectRoute,
      finalPath: redFinalPath,
      loadMs: redirectMs,
    };

    const avgDirectMs = Math.round(
      report.routeCoverage.performanceTimingsDirectRoutes.reduce((s, r) => s + r.loadMs, 0) /
        report.routeCoverage.performanceTimingsDirectRoutes.length
    );

    record(
      'SuiteE',
      'All 24 Admin page.tsx routes verified (20 standard + 1 alias + 2 dynamic detail + 1 redirect)',
      all24Ok && report.routeCoverage.functionalChecks.length === 24,
      {
        totalVerified: report.routeCoverage.functionalChecks.length,
        directRoutesMeasured: report.routeCoverage.performanceTimingsDirectRoutes.length,
        avgDirectLoadMs: avgDirectMs,
        redirectOk,
        routeFailures,
      }
    );

    // -------------------------------------------------------------------------
    // SUITE F (Part 1): Dashboard Responsive + Light/Dark Screenshots
    // -------------------------------------------------------------------------
    const viewports = [
      { name: 'desktop-1366', width: 1366, height: 768, dark: true },
      { name: 'desktop-1920', width: 1920, height: 1080, dark: false },
      { name: 'mobile-390', width: 390, height: 844, dark: true },
    ];

    const responsiveResults = [];
    let responsiveOk = true;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="admin-dashboard-overview"]', { timeout: 15000 });
      await page.evaluate(() => {
        document.documentElement.classList.remove('dark');
        document.documentElement.dataset.orbynAdminTheme = 'light';
      });
      await page.waitForTimeout(250);

      const lightOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      const lightFile = `admin-dashboard-${vp.name}-light.png`;
      await page.screenshot({ path: path.join(OUT_DIR, lightFile), fullPage: true });
      report.screenshots.push(lightFile);
      responsiveResults.push({ viewport: vp.name, mode: 'light', overflowPx: lightOverflow });
      if (lightOverflow > 1) responsiveOk = false;

      if (vp.dark) {
        await page.evaluate(() => {
          document.documentElement.classList.add('dark');
          document.documentElement.dataset.orbynAdminTheme = 'dark';
        });
        await page.waitForTimeout(250);
        const darkOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        const darkFile = `admin-dashboard-${vp.name}-dark.png`;
        await page.screenshot({ path: path.join(OUT_DIR, darkFile), fullPage: true });
        report.screenshots.push(darkFile);
        responsiveResults.push({ viewport: vp.name, mode: 'dark', overflowPx: darkOverflow });
        if (darkOverflow > 1) responsiveOk = false;
        await page.evaluate(() => {
          document.documentElement.classList.remove('dark');
          document.documentElement.dataset.orbynAdminTheme = 'light';
        });
      }
    }

    record(
      'SuiteF',
      'Admin Dashboard zero horizontal overflow across 390px, 1366px, 1920px (Light & Dark)',
      responsiveOk,
      { responsiveResults }
    );

    // Storefront `/` Regression Check
    await page.setViewportSize({ width: 1366, height: 768 });
    const homeResp = await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    const homeHasOrbynAttr = await page.evaluate(() =>
      Boolean(document.querySelector('[data-orbyn-admin]'))
    );
    await page.screenshot({
      path: path.join(OUT_DIR, 'regression-storefront-home.png'),
      fullPage: false,
    });
    report.screenshots.push('regression-storefront-home.png');

    record(
      'SuiteF',
      'Storefront `/` zero regression and zero OrbynAdmin CSS leak',
      homeResp?.status() === 200 && homeOverflow <= 1 && !homeHasOrbynAttr,
      { status: homeResp?.status(), homeOverflow, homeHasOrbynAttr }
    );

    await adminCtx.close();

    // =========================================================================
    // SUITE D: 4-Persona RBAC Matrix (Anonymous, Buyer, Seller, Admin)
    // =========================================================================
    const personas = [
      { name: 'ANONYMOUS', creds: null },
      { name: 'BUYER', creds: creds.buyer },
      { name: 'SELLER', creds: creds.seller },
      { name: 'ADMIN', creds: creds.admin },
    ];

    let rbacAllOk = true;

    for (const persona of personas) {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const p = await ctx.newPage();

      if (persona.creds) {
        await loginThroughUi(p, persona.creds.email, persona.creds.password);
      }

      const routeResults = [];
      for (const route of RBAC_REPRESENTATIVE_ROUTES) {
        const resp = await p.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
        const finalUrl = new URL(p.url());
        const pageStatus = resp?.status() ?? 0;
        const adminShellVisible = await p
          .locator('[data-orbyn-admin]')
          .first()
          .isVisible()
          .catch(() => false);
        const forbiddenVisible = await p
          .locator('[data-testid="admin-forbidden"]')
          .first()
          .isVisible()
          .catch(() => false);
        const loginFormVisible = await p
          .locator('input[type="password"]')
          .first()
          .isVisible()
          .catch(() => false);

        if (persona.name === 'BUYER' && route === '/admin') {
          await p.screenshot({
            path: path.join(OUT_DIR, 'admin-forbidden-buyer-403.png'),
            fullPage: false,
          });
          report.screenshots.push('admin-forbidden-buyer-403.png');
        }

        let expectedOk = false;
        let allowedContent = '';
        if (persona.name === 'ANONYMOUS') {
          expectedOk =
            finalUrl.pathname === '/login' &&
            !adminShellVisible &&
            !forbiddenVisible &&
            loginFormVisible;
          allowedContent = 'Redirected to /login (login form only; zero Admin DOM)';
        } else if (persona.name === 'BUYER' || persona.name === 'SELLER') {
          expectedOk =
            pageStatus === 403 &&
            finalUrl.pathname === route &&
            !adminShellVisible &&
            forbiddenVisible;
          allowedContent = 'HTTP 403 Forbidden card only (zero Admin shell/data)';
        } else {
          expectedOk =
            pageStatus === 200 &&
            finalUrl.pathname === route &&
            adminShellVisible &&
            !forbiddenVisible;
          allowedContent = 'HTTP 200 Full OrbynAdmin Console rendered';
        }

        if (!expectedOk) rbacAllOk = false;
        routeResults.push({
          route,
          pageStatus,
          finalUrl: finalUrl.pathname + finalUrl.search,
          adminShellVisible,
          forbiddenVisible,
          allowedContent,
          ok: expectedOk,
        });
      }

      // Probe Admin APIs directly within the persona's authenticated browser context
      const apiResults = await p.evaluate(async (apis) => {
        const out = [];
        for (const api of apis) {
          const r = await fetch(api, { headers: { Accept: 'application/json' } });
          out.push({ api, status: r.status });
        }
        return out;
      }, RBAC_REPRESENTATIVE_APIS);

      const expectedApiStatus =
        persona.name === 'ANONYMOUS' ? 401 : persona.name === 'ADMIN' ? 200 : 403;
      const apisOk = apiResults.every((a) => a.status === expectedApiStatus);
      if (!apisOk) rbacAllOk = false;

      report.rbacMatrix.push({
        persona: persona.name,
        expectedApiStatus,
        apisOk,
        apiResults,
        routes: routeResults,
      });

      // While logged in as SELLER, also capture Seller `/seller` regression check!
      if (persona.name === 'SELLER') {
        const sellerResp = await p.goto(`${BASE_URL}/seller`, { waitUntil: 'networkidle' });
        const sellerOverflow = await p.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        const sellerHasOrbynAttr = await p.evaluate(() =>
          Boolean(document.querySelector('[data-orbyn-admin]'))
        );
        await p.screenshot({
          path: path.join(OUT_DIR, 'regression-seller-dashboard.png'),
          fullPage: false,
        });
        report.screenshots.push('regression-seller-dashboard.png');
        record(
          'SuiteF',
          'Seller `/seller` zero regression and zero OrbynAdmin CSS leak',
          sellerResp?.status() === 200 && sellerOverflow <= 1 && !sellerHasOrbynAttr,
          { status: sellerResp?.status(), sellerOverflow, sellerHasOrbynAttr }
        );
      }

      await ctx.close();
    }

    record(
      'SuiteD',
      '4-Persona RBAC matrix verified (Anonymous 307->/login+API 401, Buyer/Seller 403+API 403, Admin 200+API 200)',
      rbacAllOk,
      {
        summary: report.rbacMatrix.map((m) => ({
          persona: m.persona,
          routesOk: m.routes.every((r) => r.ok),
          apisOk: m.apisOk,
          apiStatuses: m.apiResults.map((a) => a.status),
        })),
      }
    );

    record(
      'SuiteF',
      'Zero uncaught console or page errors during Admin session',
      consoleErrors.length === 0 && pageErrors.length === 0,
      { consoleErrors, pageErrors }
    );
  } finally {
    await browser.close();
  }

  report.summary = {
    totalChecks: results.length,
    passed: results.filter((r) => r.status === 'PASS').length,
    failed: results.filter((r) => r.status === 'FAIL').length,
    checks: results,
  };

  const reportPath = path.join(OUT_DIR, 'qa-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n=== SUMMARY ===');
  console.log(`Passed: ${report.summary.passed}/${report.summary.totalChecks}`);
  console.log(`Report: ${reportPath}`);

  if (report.summary.failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('QA runner fatal error:', err);
  process.exit(1);
});
