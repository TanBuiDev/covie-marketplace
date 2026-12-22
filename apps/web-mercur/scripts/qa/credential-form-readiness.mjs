#!/usr/bin/env node
// Use only a disposable loopback Mercur instance. No actual accounts or service calls.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const fromLegacy = createRequire(new URL('../../../web/package.json', import.meta.url));
const { chromium } = fromLegacy('@playwright/test');

const base = new URL(process.env.COVIE_QA_LOOPBACK_ORIGIN ?? 'http://127.0.0.1:34675');
if (base.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) ||
    !base.port || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
  throw new Error('Use an explicit loopback QA origin and port.');
}
const cases = [
  ['/login', '/api/v1/auth/login'],
  ['/reset-password', '/api/v1/auth/password/reset-with-google'],
  ['/onboarding/password', '/api/v1/auth/onboarding/set-password'],
];
const browser = await chromium.launch({
  headless: true,
  ...(process.env.COVIE_PLAYWRIGHT_CHROME ? { executablePath: process.env.COVIE_PLAYWRIGHT_CHROME } : {}),
});
try {
  for (const [path, endpoint] of cases) {
    for (const js of [false, true]) {
      const ctx = await browser.newContext({ javaScriptEnabled: js, serviceWorkers: 'block' });
      try {
        let submits = 0;
        const unexpected = [];
        const csrf = 'local-only-test-csrf';
        const dummy = 'Fixture-Only-012345';
        await ctx.route('**/*', async route => {
          const r = route.request(); const u = new URL(r.url());
          if (u.origin !== base.origin) return route.abort();
          if (r.method() === 'POST' && u.pathname === endpoint && js) {
            const body = r.postDataJSON();
            const valid = body.password === dummy && !u.search &&
              r.headers()['x-csrf-token'] === csrf &&
              (path !== '/login' || body.email === 'qa@example.invalid');
            if (!valid) unexpected.push('unexpected request contract');
            submits++;
            return route.fulfill({ json: { returnTo: '/' } });
          }
          if (!['GET','HEAD','OPTIONS'].includes(r.method())) {
            unexpected.push('unexpected write'); return route.abort();
          }
          if (u.pathname.startsWith('/api/')) {
            return route.fulfill({ json:
              u.pathname.endsWith('/csrf') ? { token: csrf } :
              u.pathname.endsWith('/onboarding/status') ? { valid: true } :
              u.pathname.endsWith('/google/status') ? { configured: false } : {} });
          }
          return route.continue();
        });
        const p = await ctx.newPage();
        const resp = await p.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded', timeout: 100000 });
        assert.equal(resp?.status(), 200);
        const form = p.locator('main form').first();
        if (!js) {
          const count = await form.count();
          // A static Suspense route may withhold the entire form until hydration.
          if (count) {
            assert.equal(await form.getAttribute('method'), 'post');
            assert.equal(await form.locator('input[name]:enabled,button[type=submit]:enabled').count(), 0);
          } else assert.equal(await p.locator('input[type=password]').count(), 0);
          assert.equal(submits, 0);
          console.log('PASS no-JS: ' + path + (count ? ' has POST and disabled inputs/submit' : ' exposes no credential inputs'));
        } else {
          await form.locator('input[name=password]:enabled').waitFor({ timeout: 60000 });
          assert.equal(await form.getAttribute('method'), 'post');
          if (path === '/login') await form.locator('input[name=email]').fill('qa@example.invalid');
          await form.locator('input[name=password]').fill(dummy);
          if (path !== '/login') await form.locator('input[name=confirmPassword]').fill(dummy);
          const waitPost = p.waitForResponse(r => new URL(r.url()).pathname === endpoint && r.request().method() === 'POST');
          await form.locator('button[type=submit]').click();
          assert.equal((await waitPost).status(), 200);
          assert.equal(submits, 1);
          console.log('PASS hydrated: ' + path + ' issues one same-origin CSRF JSON POST');
        }
        assert.deepEqual(unexpected, []);
      } finally { await ctx.close(); }
    }
  }
} finally { await browser.close(); }
