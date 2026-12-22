// Explicitly launched by WebMercurSsrRefreshBrowserIntegrationTest against disposable PostgreSQL.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

if (process.env.COVIE_SSR_BROWSER_TEST !== '1') {
  throw new Error('Requires the isolated SSR backend fixture.');
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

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
      // try next
    }
  }
  throw new Error('Unable to resolve @playwright/test');
}

function resolveChrome(chromium) {
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback = process.env.CHROME_EXECUTABLE_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  return fs.existsSync(fallback) ? fallback : undefined;
}

let input = '';
for await (const chunk of process.stdin) input += chunk;
const fixture = JSON.parse(input);
const origin = process.env.COVIE_SSR_WEB_URL;
const backend = process.env.COVIE_SSR_API_URL;
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ headless: true, executablePath: resolveChrome(chromium) });

try {
  const context = await browser.newContext();
  const page = await context.newPage();

  // Production Nginx routing for hydration requests; the SSR bridge itself goes to real Next.js (web-mercur).
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/v1/auth/ssr-refresh') return route.continue();
    const response = await route.fetch({ url: `${backend}${url.pathname}${url.search}` });
    return route.fulfill({ response });
  });

  const now = () => Math.floor(Date.now() / 1000);
  const host = new URL(origin).hostname;
  await context.addCookies([
    { name: 'covie_at', value: fixture.access, domain: host, path: '/', httpOnly: true, sameSite: 'Lax', expires: now() + 900 },
    { name: 'covie_rt', value: fixture.refresh, domain: host, path: '/api/v1/auth', httpOnly: true, sameSite: 'Lax', expires: now() + 2592000 },
  ]);

  await page.goto(`${origin}/cart`, { waitUntil: 'load' });
  assert.equal(new URL(page.url()).pathname, '/cart');

  // Iteration 0: Client recovery on Storefront (/cart) when covie_at is expired
  {
    const before = (await context.cookies()).find((c) => c.name === 'covie_rt').value;
    await context.addCookies([
      {
        name: 'covie_at',
        value: fixture.expiredAccess,
        domain: host,
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        expires: now() + 900,
      },
    ]);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/auth/ssr-refresh') && r.status() === 200),
      page.reload({ waitUntil: 'load' }),
    ]);
    assert.equal(new URL(page.url()).pathname, '/cart');
    const cookies = await context.cookies();
    const access = cookies.find((c) => c.name === 'covie_at');
    const refresh = cookies.find((c) => c.name === 'covie_rt');
    const binding = cookies.find((c) => c.name === 'covie_refresh_binding');
    assert.ok(access?.httpOnly && access.expires > now() + 800, 'fresh covie_at restored via client recovery');
    assert.ok(refresh?.httpOnly && refresh.path === '/api/v1/auth' && refresh.expires > now() + 29 * 86400, 'rotated covie_rt persisted');
    assert.notEqual(refresh.value, before, 'refresh token rotated on /cart client recovery');
    assert.ok(binding?.httpOnly && binding.path === '/api/v1/auth' && /^[A-Za-z0-9_-]{43}$/.test(binding.value), 'binding cookie preserved');
  }

  // Iteration 1: Server-side SSR redirect recovery on /seller when covie_at is absent
  {
    const before = (await context.cookies()).find((c) => c.name === 'covie_rt').value;
    await context.addCookies([
      { name: 'covie_at', value: 'expired', domain: host, path: '/', expires: now() - 1 },
    ]);
    assert.equal((await context.cookies()).some((c) => c.name === 'covie_at'), false);
    await page.goto(`${origin}/seller`, { waitUntil: 'load' });
    assert.equal(new URL(page.url()).pathname, '/seller');
    const cookies = await context.cookies();
    const access = cookies.find((c) => c.name === 'covie_at');
    const refresh = cookies.find((c) => c.name === 'covie_rt');
    const binding = cookies.find((c) => c.name === 'covie_refresh_binding');
    assert.ok(access?.httpOnly && access.expires > now() + 800, 'fresh covie_at restored via SSR redirect');
    assert.ok(refresh?.httpOnly && refresh.path === '/api/v1/auth' && refresh.expires > now() + 29 * 86400, 'rotated covie_rt persisted');
    assert.notEqual(refresh.value, before, 'refresh token rotated on SSR /seller F5');
    assert.ok(binding?.httpOnly && binding.path === '/api/v1/auth' && /^[A-Za-z0-9_-]{43}$/.test(binding.value), 'binding cookie preserved');
  }

  for (const refresh of [fixture.revoked, fixture.expired]) {
    await context.addCookies([
      { name: 'covie_at', value: 'expired', domain: host, path: '/', expires: now() - 1 },
      { name: 'covie_rt', value: refresh, domain: host, path: '/api/v1/auth', httpOnly: true, sameSite: 'Lax', expires: now() + 86400 },
    ]);
    await page.goto(`${origin}/seller`, { waitUntil: 'load' });
    assert.equal(new URL(page.url()).pathname, '/login');
    assert.equal(new URL(page.url()).searchParams.get('returnTo'), '/seller');
    assert.equal((await context.cookies()).some((c) => c.name === 'covie_rt'), false);
  }

  process.stdout.write(JSON.stringify({ app: 'web-mercur', f5Refreshes: 2, revokedAndExpired: 'login', cookiePaths: 'preserved' }));
} finally {
  await browser.close();
}
