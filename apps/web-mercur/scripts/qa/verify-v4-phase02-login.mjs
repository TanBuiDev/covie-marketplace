#!/usr/bin/env node
/**
 * CoVie V4 — Phase 02 Unified Login, /register Redirect, Remember Me & Google Status Browser Verification
 * Usage: node apps/web-mercur/scripts/qa/verify-v4-phase02-login.mjs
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
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v4/phase-02');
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

function loadCreds() {
  const fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
  return {
    buyer: { email: fixture.buyerEmail, password: fixture.buyerPassword },
  };
}

async function resolveChrome(chromium) {
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback =
    process.env.CHROME_EXECUTABLE_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  return fs.existsSync(fallback) ? fallback : undefined;
}

const results = [];
function record(id, pass, detail) {
  results.push({ id, pass, detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
}

const { chromium } = loadPlaywright();
const creds = loadCreds();
const executablePath = await resolveChrome(chromium);
const browser = await chromium.launch({ headless: true, executablePath });

let liveGoogleConfigured = false;

try {
  // 1. /register redirects to /login preserving safeReturnTo
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();

    await page.goto(`${BASE_URL}/register?next=${encodeURIComponent('/account?tab=orders')}`, {
      waitUntil: 'networkidle',
    });
    const u1 = new URL(page.url());
    record(
      'P02-REGISTER-REDIRECT-PRESERVES-RETURNTO',
      u1.pathname === '/login' && u1.searchParams.get('returnTo') === '/account?tab=orders',
      `Final URL: ${u1.pathname}${u1.search}`
    );

    await page.goto(`${BASE_URL}/register?returnTo=${encodeURIComponent('https://evil.example/phish')}`, {
      waitUntil: 'networkidle',
    });
    const u2 = new URL(page.url());
    record(
      'P02-REGISTER-OPEN-REDIRECT-BLOCKED',
      u2.pathname === '/login' && !u2.search.includes('evil.example'),
      `Sanitized URL: ${u2.pathname}${u2.search}`
    );

    // Unified /login UI inspection + zero /register links + Google status check
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(String(e)));

    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    const hasGoogleBtn = await page.locator('[data-testid="login-google-btn"]').isVisible();
    const hasRememberMe = await page.locator('[data-testid="login-remember-me"]').isVisible();
    const rememberChecked = await page.locator('[data-testid="login-remember-me"]').isChecked();
    const hasEmailSubmit = await page.locator('[data-testid="login-submit-btn"]').isVisible();
    const hasRegisterLink = (await page.locator('a[href*="/register"]').count()) > 0;

    const statusJson = await page.evaluate(async () => {
      const r = await fetch('/api/v1/auth/google/status');
      return r.json();
    });
    liveGoogleConfigured = Boolean(statusJson?.configured);

    record(
      'P02-UNIFIED-LOGIN-SURFACE',
      hasGoogleBtn && hasRememberMe && !rememberChecked && hasEmailSubmit && !hasRegisterLink,
      `googleBtn=${hasGoogleBtn}, rememberMeDefaultChecked=${rememberChecked}, emailBtn=${hasEmailSubmit}, duplicateRegisterLinks=${hasRegisterLink}, googleConfigured=${liveGoogleConfigured}`
    );

    // /onboarding/password calls GET /api/v1/auth/onboarding/status safely without cookie
    await page.goto(`${BASE_URL}/onboarding/password`, { waitUntil: 'networkidle' });
    const missingBannerVisible = await page.locator('[data-testid="action-ticket-missing"]').isVisible();
    record(
      'P02-ONBOARDING-STATUS-PROBE',
      missingBannerVisible && consoleErrors.length === 0 && pageErrors.length === 0,
      `missingBannerVisible=${missingBannerVisible}, consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
    );
    await ctx.close();
  }

  // 2. Remember Me UNCHECKED -> session cookies + returnTo navigation
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}/login?returnTo=${encodeURIComponent('/needs')}`, {
      waitUntil: 'networkidle',
    });
    await page.locator('#main-content input[name="email"]').fill(creds.buyer.email);
    await page.locator('#main-content input[name="password"]').fill(creds.buyer.password);
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST'),
      page.locator('[data-testid="login-submit-btn"]').click(),
    ]);
    assert.equal(res.status(), 200);
    await page.waitForURL('**/needs**', { timeout: 10000 });
    const cookies = await ctx.cookies();
    const rt = cookies.find((c) => c.name === 'covie_rt');
    record(
      'P02-LOGIN-UNCHECKED-SESSION-COOKIE',
      new URL(page.url()).pathname === '/needs' && rt?.expires === -1,
      `pathname=${new URL(page.url()).pathname}, covie_rt.expires=${rt?.expires}`
    );
    await ctx.close();
  }

  // 3. Remember Me CHECKED -> persistent cookies (Max-Age ~30d on covie_rt, ~15m on covie_at)
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}/login?returnTo=${encodeURIComponent('/account')}`, {
      waitUntil: 'networkidle',
    });
    await page.locator('[data-testid="login-remember-me"]').check();
    await page.locator('#main-content input[name="email"]').fill(creds.buyer.email);
    await page.locator('#main-content input[name="password"]').fill(creds.buyer.password);
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST'),
      page.locator('[data-testid="login-submit-btn"]').click(),
    ]);
    assert.equal(res.status(), 200);
    await page.waitForURL('**/account**', { timeout: 10000 });
    const nowSec = Math.floor(Date.now() / 1000);
    const cookies = await ctx.cookies();
    const rt = cookies.find((c) => c.name === 'covie_rt');
    const at = cookies.find((c) => c.name === 'covie_at');
    record(
      'P02-LOGIN-CHECKED-PERSISTENT-COOKIE',
      Boolean(rt && at && rt.expires > nowSec + 29 * 86400 && at.expires > nowSec + 600),
      `rtTtlDays=${rt ? ((rt.expires - nowSec) / 86400).toFixed(2) : 'none'}, atTtlMin=${at ? ((at.expires - nowSec) / 60).toFixed(1) : 'none'}`
    );
    await ctx.close();
  }
} finally {
  await browser.close();
}

const passed = results.filter((r) => r.pass).length;
fs.writeFileSync(
  path.join(OUT_DIR, 'phase02-browser-report.json'),
  JSON.stringify({ total: results.length, passed, liveGoogleConfigured, results }, null, 2)
);
console.log(`\nPhase 02 Browser Verification: ${passed}/${results.length} PASS (liveGoogleConfigured=${liveGoogleConfigured})`);
if (passed !== results.length) process.exit(1);
