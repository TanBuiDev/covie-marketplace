#!/usr/bin/env node
/**
 * CoVie Continuous V3 — Phase 01 Admin Network Trace & Performance Measurement (AD-03, AD-10)
 * Measures Admin route load timing, FCP, LCP, CLS, JS/CSS bytes, Hero/Storefront leak checks,
 * and client/SSR API requests on the exact same machine & fixture before and after hardening.
 *
 * Usage:
 *   node apps/web-mercur/scripts/qa/measure-admin-perf.mjs --label=before
 *   node apps/web-mercur/scripts/qa/measure-admin-perf.mjs --label=after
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
fs.mkdirSync(OUT_DIR, { recursive: true });

const labelArg = process.argv.find((a) => a.startsWith('--label='));
const LABEL = labelArg ? labelArg.split('=')[1] : 'snapshot';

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

function loadAdminCreds() {
  const fixture = fs.existsSync(FIXTURE_PATH)
    ? JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'))
    : {};
  const email = process.env.COVIE_QA_ADMIN_EMAIL || fixture.adminEmail || '';
  const password = process.env.COVIE_QA_ADMIN_PASSWORD || fixture.adminPassword || '';
  if (!email || !password) throw new Error(`Missing admin credentials in ${FIXTURE_PATH}`);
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
  return fs.existsSync(fallback) ? fallback : undefined;
}

function median(nums) {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

async function measureRoute(context, routePath) {
  const runs = [];
  for (let i = 0; i < 3; i++) {
    const page = await context.newPage();
    const requests = [];
    let jsBytes = 0;
    let cssBytes = 0;
    let jsCount = 0;
    let cssCount = 0;

    page.on('response', async (res) => {
      try {
        const url = res.url();
        const type = res.request().resourceType();
        const pathname = new URL(url).pathname;
        if (pathname.startsWith('/api/')) {
          requests.push({ method: res.request().method(), pathname, status: res.status() });
        }
        const headers = res.headers();
        const cl = Number(headers['content-length'] || 0);
        const bodyLen = cl > 0 ? cl : (await res.body().catch(() => Buffer.alloc(0))).length;
        if (type === 'script') {
          jsBytes += bodyLen;
          jsCount += 1;
        } else if (type === 'stylesheet') {
          cssBytes += bodyLen;
          cssCount += 1;
        }
      } catch {
        // ignore aborted
      }
    });

    await page.addInitScript(() => {
      window.__cls = 0;
      window.__lcp = 0;
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.__cls += entry.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          if (entries.length) window.__lcp = Math.round(entries[entries.length - 1].startTime);
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      } catch {
        // ignore unsupported
      }
    });

    const t0 = Date.now();
    const resp = await page.goto(`${BASE_URL}${routePath}`, { waitUntil: 'networkidle' });
    const navMs = Date.now() - t0;
    await page.waitForTimeout(300);

    const perf = await page.evaluate(() => {
      const fcpEntry = performance.getEntriesByName('first-contentful-paint')[0];
      const navEntry = performance.getEntriesByType('navigation')[0];
      const html = document.documentElement.outerHTML;
      return {
        fcpMs: fcpEntry ? Math.round(fcpEntry.startTime) : 0,
        lcpMs: window.__lcp || 0,
        cls: Number((window.__cls || 0).toFixed(4)),
        domInteractiveMs: navEntry ? Math.round(navEntry.domInteractive) : 0,
        hasStorefrontHeader: Boolean(document.querySelector('#covie-app-shell')),
        hasHeroAssetRef: html.includes('hero-bong-lua') || html.includes('covie-hero'),
        hasOrbynAdmin: Boolean(document.querySelector('[data-orbyn-admin]')),
        ssrHtmlBytes: html.length,
      };
    });

    runs.push({
      httpStatus: resp?.status() ?? 0,
      navMs,
      ...perf,
      jsCount,
      jsBytes,
      cssCount,
      cssBytes,
      apiRequests: requests,
    });
    await page.close();
  }

  return {
    route: routePath,
    runsCount: runs.length,
    medianNavMs: median(runs.map((r) => r.navMs)),
    medianFcpMs: median(runs.map((r) => r.fcpMs)),
    medianLcpMs: median(runs.map((r) => r.lcpMs)),
    maxCls: Math.max(...runs.map((r) => r.cls)),
    medianJsBytes: median(runs.map((r) => r.jsBytes)),
    medianCssBytes: median(runs.map((r) => r.cssBytes)),
    jsCount: runs[0].jsCount,
    cssCount: runs[0].cssCount,
    ssrHtmlBytes: median(runs.map((r) => r.ssrHtmlBytes)),
    hasStorefrontHeader: runs.some((r) => r.hasStorefrontHeader),
    hasHeroAssetRef: runs.some((r) => r.hasHeroAssetRef),
    hasOrbynAdmin: runs.every((r) => r.hasOrbynAdmin),
    apiRequestsSample: runs[0].apiRequests,
  };
}

async function main() {
  const { chromium } = loadPlaywright();
  const creds = loadAdminCreds();
  const executablePath = await resolveChrome(chromium);
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const loginPage = await ctx.newPage();
    await loginPage.goto(`${BASE_URL}/login?next=/admin`, { waitUntil: 'networkidle' });
    await loginPage.locator('#main-content input[type="email"], #main-content input[name="email"]').first().fill(creds.email);
    await loginPage.locator('#main-content input[type="password"], #main-content input[name="password"]').first().fill(creds.password);
    const [loginRes] = await Promise.all([
      loginPage.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST', { timeout: 15000 }),
      loginPage.locator('#main-content button[type="submit"]').first().click(),
    ]);
    if (loginRes.status() !== 200) throw new Error(`Admin login failed: HTTP ${loginRes.status()}`);
    await loginPage.waitForTimeout(500);
    await loginPage.close();

    const routes = ['/admin', '/admin/orders', '/admin/support', '/admin/users'];
    const metrics = [];
    for (const r of routes) {
      metrics.push(await measureRoute(ctx, r));
    }

    const out = {
      label: LABEL,
      measuredAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      routes: metrics,
    };

    const outFile = path.join(OUT_DIR, `perf-${LABEL}.json`);
    fs.writeFileSync(outFile, JSON.stringify(out, null, 2), 'utf8');
    console.log(JSON.stringify(out, null, 2));
    console.log(`Saved: ${outFile}`);
    await ctx.close();
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
