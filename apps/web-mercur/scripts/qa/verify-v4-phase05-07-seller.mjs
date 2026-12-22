#!/usr/bin/env node
/**
 * CoVie V4 — Phases 05-07 Seller Features Browser E2E Verification
 * Covers:
 * - S35: /seller/inventory movement history tab + filters + Vietnamese labels
 * - S29: /seller/catalog CSV template + dry-run preview + atomic confirm + bulk-edit archive cleanup
 * - AN-01..03: /seller/analytics streaming CSV export headers (X-Export-Truncated: false, X-Export-Total-Rows)
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const BASE_URL = (process.env.COVIE_BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
const FIXTURE_PATH =
  process.env.COVIE_QA_FIXTURE_PATH || path.join(REPO_ROOT, '.local/dev/ui-fixture.json');
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v4/phase-08');
fs.mkdirSync(OUT_DIR, { recursive: true });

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

function resolveChrome(chromium) {
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback =
    process.env.CHROME_EXECUTABLE_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  return fs.existsSync(fallback) ? fallback : undefined;
}

const fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ headless: true, executablePath: resolveChrome(chromium) });
const results = [];
function record(id, pass, detail) {
  results.push({ id, pass, detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
}

try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  // 1. Login as Seller
  await page.goto(`${BASE_URL}/login?returnTo=${encodeURIComponent('/seller')}`, {
    waitUntil: 'networkidle',
  });
  await page.locator('#main-content input[name="email"]').fill(fixture.sellerEmail);
  await page.locator('#main-content input[name="password"]').fill(fixture.sellerPassword);
  const [loginRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST'),
    page.locator('[data-testid="login-submit-btn"]').click(),
  ]);
  assert.equal(loginRes.status(), 200, 'Seller login HTTP 200');
  await page.waitForURL('**/seller**', { timeout: 10000 });

  // 2. S35 Inventory Movement History
  await page.goto(`${BASE_URL}/seller/inventory`, { waitUntil: 'networkidle' });
  const [movRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/inventory/movements') && r.request().method() === 'GET'),
    page.locator('[data-testid="inventory-tab-movements"]').click(),
  ]);
  assert.equal(movRes.status(), 200, 'Movements endpoint HTTP 200');
  await page.locator('[data-testid="inventory-movements-panel"]').waitFor({ state: 'visible', timeout: 10000 });
  const movPanelText = (await page.locator('[data-testid="inventory-movements-panel"]').textContent()) || '';
  const noRawEnum = !/\b(STOCK_IN|STOCK_OUT|RELEASE_RESERVATION|ADJUSTMENT_IN|ADJUSTMENT_OUT)\b/.test(
    movPanelText
  );
  record('P05-INVENTORY-MOVEMENTS-UI', noRawEnum, `movementsStatus=${movRes.status()}, noRawEnums=${noRawEnum}`);

  // 3. S29 Bulk Catalog CSV Template + Preview + Confirm + Bulk Edit cleanup
  await page.goto(`${BASE_URL}/seller/catalog`, { waitUntil: 'networkidle' });
  await page.locator('[data-testid="seller-catalog-bulk-import-open"]').click();
  await page.locator('[data-testid="bulk-import-modal"]').waitFor({ state: 'visible', timeout: 10000 });

  const [tplRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/catalog-items/import/template')),
    page.locator('[data-testid="bulk-csv-template-btn"]').click(),
  ]);
  assert.equal(tplRes.status(), 200, 'CSV template HTTP 200');
  const tplCsv = await page.evaluate(async (url) => {
    const r = await fetch(url, { credentials: 'include' });
    return await r.text();
  }, tplRes.url());
  const tplLines = tplCsv.replace(/^\uFEFF/, '').trim().split('\n');
  assert.ok(tplLines.length >= 2 && tplLines[0].includes('name,type,listing_kind'), 'Template has header and sample');

  const sampleCols = tplLines[1].split(',');
  const headerLine = tplLines[0];
  const uniqueName = `QA-V4-Bulk-${Date.now()}`;
  const validLine = [uniqueName, ...sampleCols.slice(1)].join(',');
  const mixedCsv = `${headerLine}\n${validLine}\n=CMD(),PRODUCT,STANDARD,${sampleCols[3]},Formula,${sampleCols[5]},25000,TRACKED\n`;

  await page.locator('[data-testid="bulk-csv-textarea"]').fill(mixedCsv);
  const [prevRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/catalog-items/import/preview') && r.request().method() === 'POST'),
    page.locator('[data-testid="bulk-csv-preview-btn"]').click(),
  ]);
  assert.equal(prevRes.status(), 200, 'CSV preview HTTP 200');
  const prevJson = await prevRes.json();
  record(
    'P06-BULK-PREVIEW-GUARD',
    prevJson.totalRows === 2 && prevJson.validRows === 1 && prevJson.invalidRows === 1,
    `total=${prevJson.totalRows}, valid=${prevJson.validRows}, invalid=${prevJson.invalidRows}`
  );

  // Replace with 1 clean valid item, preview & confirm
  const cleanCsv = `${headerLine}\n${validLine}\n`;
  await page.locator('[data-testid="bulk-csv-textarea"]').fill(cleanCsv);
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/catalog-items/import/preview') && r.request().method() === 'POST'),
    page.locator('[data-testid="bulk-csv-preview-btn"]').click(),
  ]);
  const [confirmRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/catalog-items/import/confirm') && r.request().method() === 'POST'),
    page.locator('[data-testid="bulk-csv-confirm-btn"]').click(),
  ]);
  assert.equal(confirmRes.status(), 200, 'CSV confirm HTTP 200');
  const confirmJson = await confirmRes.json();
  const createdId = confirmJson?.rowResults?.[0]?.createdItemId;
  record(
    'P06-BULK-CONFIRM-ATOMIC',
    confirmJson.createdCount === 1 && Boolean(createdId),
    `created=${confirmJson.createdCount}, itemId=${createdId}`
  );

  // Close modal, select created item, bulk-edit ARCHIVE to keep local DB clean
  await page.locator('[data-testid="bulk-import-modal"] button', { hasText: 'Đóng' }).click();
  if (createdId) {
    const chk = page.locator(`[data-testid="catalog-select-${createdId}"]`);
    await chk.waitFor({ state: 'visible', timeout: 10000 });
    await chk.check();
    await page.locator('[data-testid="seller-catalog-bulk-bar"]').waitFor({ state: 'visible', timeout: 5000 });
    const [bulkEditRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/catalog-items/bulk-edit') && r.request().method() === 'POST'),
      page.locator('[data-testid="bulk-edit-archive"]').click(),
    ]);
    const bulkEditJson = await bulkEditRes.json();
    record(
      'P06-BULK-EDIT-ARCHIVE',
      bulkEditRes.status() === 200 && bulkEditJson.succeededCount === 1,
      `status=${bulkEditRes.status()}, succeeded=${bulkEditJson.succeededCount}`
    );
  } else {
    record('P06-BULK-EDIT-ARCHIVE', false, 'Missing createdItemId from import confirm');
  }

  // 4. AN-01..03 Streaming CSV export headers
  await page.goto(`${BASE_URL}/seller/analytics`, { waitUntil: 'networkidle' });
  const [csvRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/analytics/export.csv')),
    page.locator('[data-testid="seller-analytics-export-csv"]').click(),
  ]);
  const totalHeader = csvRes.headers()['x-export-total-rows'];
  const truncHeader = csvRes.headers()['x-export-truncated'];
  const hasMoreHeader = csvRes.headers()['x-export-has-more'];
  record(
    'P07-ANALYTICS-STREAM-HEADERS',
    csvRes.status() === 200 && truncHeader === 'false' && hasMoreHeader === 'false' && totalHeader !== undefined,
    `status=${csvRes.status()}, X-Export-Total-Rows=${totalHeader}, truncated=${truncHeader}`
  );

  record(
    'P05-07-ZERO-CONSOLE-ERRORS',
    consoleErrors.length === 0 && pageErrors.length === 0,
    `consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
  );
  await ctx.close();
} finally {
  await browser.close();
}

const passed = results.filter((r) => r.pass).length;
fs.writeFileSync(
  path.join(OUT_DIR, 'seller-v4-browser-report.json'),
  JSON.stringify({ total: results.length, passed, results }, null, 2)
);
console.log(`\nPhases 05-07 Seller V4 Browser Verification: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
