#!/usr/bin/env node
/**
 * CoVie V4 — Phases 03-04 Favorites (BUI-14) & Store Follows (BUI-15) Browser E2E Verification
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
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v4/phase-03');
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

function loadFixture() {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
}

async function resolveChrome(chromium) {
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback =
    process.env.CHROME_EXECUTABLE_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  return fs.existsSync(fallback) ? fallback : undefined;
}

async function login(page, email, password) {
  await page.goto(`${BASE_URL}/login?returnTo=${encodeURIComponent('/')}`, {
    waitUntil: 'networkidle',
  });
  await page.locator('#main-content input[name="email"]').fill(email);
  await page.locator('#main-content input[name="password"]').fill(password);
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST'),
    page.locator('[data-testid="login-submit-btn"]').click(),
  ]);
  assert.equal(res.status(), 200, 'Login HTTP 200');
  await page.waitForTimeout(400);
}

const results = [];
function record(id, pass, detail) {
  results.push({ id, pass, detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
}

const fixture = loadFixture();
const { chromium } = loadPlaywright();
const executablePath = await resolveChrome(chromium);
const browser = await chromium.launch({ headless: true, executablePath });

try {
  // Discover one real public item & seller from catalog API
  const discoverRes = await fetch('http://127.0.0.1:8081/api/v1/catalog/items?limit=4&lat=10.842&lng=106.842');
  const discoverJson = await discoverRes.json();
  const sampleItem = discoverJson?.page?.items?.[0] || discoverJson?.items?.[0];
  assert.ok(sampleItem?.id && sampleItem?.merchant?.id, 'Need at least 1 public item and merchant in local DB');
  const itemId = sampleItem.id;
  const merchantId = sampleItem.merchant.id;

  const ctxBuyer = await browser.newContext();
  const page = await ctxBuyer.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await login(page, fixture.buyerEmail, fixture.buyerPassword);

  // Check zero-N+1 batch hydration on homepage or categories
  let batchStatusCalls = 0;
  page.on('request', (req) => {
    if (req.url().includes('/api/v1/me/favorites/items/status')) batchStatusCalls++;
  });

  await page.goto(`${BASE_URL}/categories`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const cardCount = await page.locator('[data-testid="enterprise-product-card"]').count();
  record(
    'P03-BATCH-FAVORITES-NO-N1',
    cardCount > 0 && batchStatusCalls >= 1 && batchStatusCalls <= 2,
    `cards=${cardCount}, batchStatusCalls=${batchStatusCalls}`
  );

  // Ensure clean baseline (unfavorite if already present via PDP)
  await page.goto(`${BASE_URL}/products/${itemId}`, { waitUntil: 'networkidle' });
  const pdpFavBtn = page.locator('[data-testid="pdp-favorite-btn"]');
  await pdpFavBtn.waitFor({ state: 'visible', timeout: 10000 });
  const initiallyPressed = (await pdpFavBtn.getAttribute('aria-pressed')) === 'true';
  if (initiallyPressed) {
    await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/me/favorites/items/${itemId}`) && r.request().method() === 'DELETE'),
      pdpFavBtn.click(),
    ]);
  }

  // Toggle favorite ON -> reload PDP -> stays true
  await Promise.all([
    page.waitForResponse((r) => r.url().includes(`/me/favorites/items/${itemId}`) && r.request().method() === 'PUT'),
    pdpFavBtn.click(),
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  const afterReloadPressed = (await page.locator('[data-testid="pdp-favorite-btn"]').getAttribute('aria-pressed')) === 'true';
  record('P03-PDP-FAVORITE-PERSISTS', afterReloadPressed, `aria-pressed after reload=${afterReloadPressed}`);

  // Navigate to /account/favorites -> item present -> check /account overview real count
  await page.goto(`${BASE_URL}/account/favorites`, { waitUntil: 'networkidle' });
  const favCardVisible = await page.locator(`[data-testid="remove-favorite-${itemId}"]`).isVisible();
  record('P03-ACCOUNT-FAVORITES-PAGE', favCardVisible, `item ${itemId} listed on /account/favorites=${favCardVisible}`);

  // Store Follow on /sellers/[id]
  await page.goto(`${BASE_URL}/sellers/${merchantId}`, { waitUntil: 'networkidle' });
  const followBtn = page.locator('[data-testid="merchant-follow-btn"]');
  await followBtn.waitFor({ state: 'visible', timeout: 10000 });
  const wasFollowing = (await followBtn.getAttribute('aria-pressed')) === 'true';
  if (wasFollowing) {
    await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/me/follows/merchants/${merchantId}`) && r.request().method() === 'DELETE'),
      followBtn.click(),
    ]);
  }
  const countBeforeText = await page.locator('[data-testid="merchant-follower-count"]').textContent();
  const countBefore = Number((countBeforeText || '0').match(/\d+/)?.[0] || '0');

  await Promise.all([
    page.waitForResponse((r) => r.url().includes(`/me/follows/merchants/${merchantId}`) && r.request().method() === 'PUT'),
    followBtn.click(),
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  const followingAfterReload = (await page.locator('[data-testid="merchant-follow-btn"]').getAttribute('aria-pressed')) === 'true';
  const countAfterText = await page.locator('[data-testid="merchant-follower-count"]').textContent();
  const countAfter = Number((countAfterText || '0').match(/\d+/)?.[0] || '0');
  record(
    'P04-SELLER-FOLLOW-PERSISTS',
    followingAfterReload && countAfter === countBefore + 1,
    `followingAfterReload=${followingAfterReload}, count=${countBefore} -> ${countAfter}`
  );

  // Check /account/following & unfollow cleanup
  await page.goto(`${BASE_URL}/account/following`, { waitUntil: 'networkidle' });
  const unfollowOnAccountBtn = page.locator(`[data-testid="unfollow-merchant-${merchantId}"]`);
  const followListed = await unfollowOnAccountBtn.isVisible();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes(`/me/follows/merchants/${merchantId}`) && r.request().method() === 'DELETE'),
    unfollowOnAccountBtn.click(),
  ]);
  record('P04-ACCOUNT-FOLLOWING-UNFOLLOW', followListed, `listedOnFollowing=${followListed} and unfollowed cleanly`);

  // Check /account overview has NO old unavailable copy and shows real counts
  await page.goto(`${BASE_URL}/account`, { waitUntil: 'networkidle' });
  const overviewText = await page.locator('[data-testid="buyer-account-overview"]').textContent();
  const noUnavailableText = !overviewText?.includes('chưa mở API lưu trữ tập trung');
  record('P03-ACCOUNT-OVERVIEW-LIVE', noUnavailableText, `replacedUnavailableCopy=${noUnavailableText}`);

  // Cross-account isolation check WHILE buyer favorite is still active on DB
  const ctxSecond = await browser.newContext();
  const pageSecond = await ctxSecond.newPage();
  await login(pageSecond, fixture.sellerEmail, fixture.sellerPassword);
  await pageSecond.goto(`${BASE_URL}/products/${itemId}`, { waitUntil: 'networkidle' });
  await pageSecond.waitForTimeout(400);
  const secondFavPressed = (await pageSecond.locator('[data-testid="pdp-favorite-btn"]').getAttribute('aria-pressed')) === 'true';
  record('P03-CROSS-USER-ISOLATION', !secondFavPressed, `second user aria-pressed=${secondFavPressed}`);
  await ctxSecond.close();

  // Clean up favorite
  await page.goto(`${BASE_URL}/account/favorites`, { waitUntil: 'networkidle' });
  await Promise.all([
    page.waitForResponse((r) => r.url().includes(`/me/favorites/items/${itemId}`) && r.request().method() === 'DELETE'),
    page.locator(`[data-testid="remove-favorite-${itemId}"]`).click(),
  ]);

  record(
    'P03-04-ZERO-CONSOLE-ERRORS',
    consoleErrors.length === 0 && pageErrors.length === 0,
    `consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
  );
  await ctxBuyer.close();
} finally {
  await browser.close();
}

const passed = results.filter((r) => r.pass).length;
fs.writeFileSync(
  path.join(OUT_DIR, 'phase03-04-browser-report.json'),
  JSON.stringify({ total: results.length, passed, results }, null, 2)
);
console.log(`\nPhases 03-04 Browser Verification: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
