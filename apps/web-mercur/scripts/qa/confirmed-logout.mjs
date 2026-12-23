import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const requireWeb = createRequire(fileURLToPath(new URL('../../../web/package.json', import.meta.url)));
const { chromium, expect } = requireWeb('@playwright/test');
const origin = process.env.COVIE_QA_BASE_URL;
assert.match(origin ?? '', /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, 'Use an isolated localhost frontend with synthetic SSR /me, /me/merchants and /admin/access/me.');
const fallback = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROME_EXECUTABLE_PATH || (existsSync(chromium.executablePath()) ? chromium.executablePath() : existsSync(fallback) ? fallback : undefined);
const browser = await chromium.launch({ headless: true, executablePath });
const user = { id: 'fixture-user', displayName: 'Logout Test User', globalRoles: ['ADMIN'] };
const cases = [
  { route: '/account', surface: 'buyer', destination: '/' },
  { route: '/seller/support', surface: 'seller', destination: '/login' },
  { route: '/admin/system-health', surface: 'admin', destination: '/login' },
];

try {
  for (const { route, surface, destination } of cases) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    try {
      await context.addCookies([{ name: 'covie_qa', value: 'synthetic', url: origin }]);
      const page = await context.newPage();
      const outcomes = [200, 401, 403, 503, 'offline', 204];
      let calls = 0;
      await page.route('**/*', async (intercept) => {
        const req = intercept.request();
        const url = new URL(req.url());
        if (url.origin !== origin) return intercept.abort();
        if (req.method() === 'POST' && url.pathname === '/api/v1/auth/logout') {
          const status = outcomes[calls++];
          if (status === 'offline') return intercept.abort('connectionrefused');
          if (status === 204) return intercept.fulfill({ status: 204 });
          // 200 could be a proxy or sign-in HTML response; it is not the documented logout acknowledgement.
          return intercept.fulfill({ status, contentType: status === 200 ? 'text/html' : 'application/json', body: status === 200 ? '<html></html>' : '{}' });
        }
        if (req.method() !== 'GET') return intercept.abort();
        if (calls === outcomes.length && req.isNavigationRequest() && url.pathname === destination) {
          return intercept.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Public landing fixture</h1>' });
        }
        if (url.pathname === '/api/session') return intercept.fulfill({ json: { user, status: 'authenticated' } });
        if (url.pathname === '/api/v1/auth/csrf') return intercept.fulfill({ json: { token: 'fixture' } });
        return intercept.continue();
      });
      await page.goto(origin + route, { waitUntil: 'domcontentloaded', timeout: 180_000 });
      if (surface !== 'buyer') {
        const trigger = page.getByTestId(surface === 'admin' ? 'admin-sidebar-user-trigger' : 'seller-user-menu-trigger');
        const item = surface === 'admin' ? page.getByRole('menuitem', { name: 'Đăng xuất' }) : page.getByTestId('seller-logout-button');
        // The server-rendered menu trigger can be visible before React attaches event listeners.
        await expect(async () => {
          if (!(await item.isVisible())) await trigger.press('ArrowDown');
          await expect(item).toBeVisible({ timeout: 1500 });
        }).toPass({ timeout: 25000 });
        await item.click();
      } else {
        await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
      }
      const guard = page.getByTestId('logout-guard');
      for (let i=0; i<outcomes.length-1; i++) {
        await expect(guard.getByText('Chưa xác nhận được đăng xuất')).toBeVisible();
        assert.equal(new URL(page.url()).pathname, route);
        assert.equal(calls, i+1);
        const privateLabels = page.getByText(/Logout Test (Shop|User)/);
        await expect(privateLabels).toHaveCount(0);
        assert.notEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('covie_auth_event') || 'null')?.type), 'logout');
        await guard.getByRole('button', { name: 'Thử đăng xuất lại' }).click();
      }
      await expect(page.getByRole('heading', { name: 'Public landing fixture' })).toBeVisible();
      assert.equal(new URL(page.url()).pathname, destination);
      assert.equal(calls, outcomes.length);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('covie_auth_event') || 'null')?.type), 'logout');
      console.log('PASS ' + surface + ': HTTP 200/401/403/503/offline stay locked and retryable; 204 confirms logout and redirects.');
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
