// Browser regression for the Mercur admin catalog against a loopback-only SSR fixture.
// Set COVIE_CATALOG_FIXTURE_URL to the local web origin backed by fake /me and /admin/access/me.
// Never signs in, uses real credentials, calls production or writes catalog data.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium, expect } = createRequire(new URL('../../../web/package.json', import.meta.url))('@playwright/test');

const origin = new URL(process.env.COVIE_CATALOG_FIXTURE_URL ?? '');
assert.ok(origin.protocol === 'http:' && ['localhost','127.0.0.1'].includes(origin.hostname));
const cached = chromium.executablePath();
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ headless: true, executablePath: existsSync(cached)
  ? cached : (process.env.CHROME_EXECUTABLE_PATH || (existsSync(chrome) ? chrome : undefined)) });
const rows = Array.from({ length: 7 }, (_, i) => ({
  id: String(i + 1), name: `Fixture ${i + 1}`, type: i < 5 ? 'PRODUCT' : 'SERVICE',
  listingStatus: 'ACTIVE', moderationStatus: 'APPROVED', listingKind: 'STANDARD',
}));
try {
  const context = await browser.newContext({serviceWorkers: 'block'});
  await context.addCookies([{ name: 'covie_qa', value: 'synthetic', url: origin.origin }]);
  const page = await context.newPage();
  let mode = 'unavailable';
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin || route.request().method() !== 'GET') return route.abort();
    if (url.pathname !== '/api/v1/admin/catalog-items') return route.continue();
    if (mode === 'unavailable') return route.fulfill({status:404, json:{error:{code:'RESOURCE_NOT_FOUND',message:'Catalog item not found.'}}});
    if (mode === 'malformed') return route.fulfill({status:200, json:{unexpected:[]}});
    const filter = url.searchParams.get('type');
    const matched = mode === 'empty' ? [] : rows.filter(row => !filter || row.type === filter);
    return route.fulfill({status:200,json:{items:matched,total:matched.length,page:0,size:100}});
  });
  await page.goto(new URL('/admin/listings', origin).href, {timeout:120_000,waitUntil:'domcontentloaded'});
  const root = page.getByTestId('admin-listings-page');
  const stats = root.getByTestId('catalog-stats');
  const table = root.getByRole('table');
  const zero = root.getByText('Chưa có tin đăng nào phù hợp.');
  await expect(root.getByText('Danh mục quản trị chưa khả dụng.', {exact:false})).toBeVisible({timeout:60_000});
  await expect(stats).toHaveCount(0);
  await expect(table).toHaveCount(0);
  await expect(zero).toHaveCount(0);
  mode = 'available';
  await root.getByRole('button',{name:'Thử lại'}).click();
  await expect(table.getByText('Fixture 7')).toBeVisible();
  await expect(stats.locator('span.tabular-nums')).toHaveText(['7','7','5','2']);
  await root.getByRole('tab',{name:'Dịch vụ'}).click();
  await expect(stats.locator('span.tabular-nums')).toHaveText(['2','2','0','2']);
  await expect(table.getByText('Fixture 1')).toHaveCount(0);
  mode = 'malformed';
  await root.getByRole('button',{name:'Làm mới'}).click();
  await expect(root.getByText('Không thể tải danh sách tin đăng.')).toBeVisible();
  await expect(stats).toHaveCount(0);
  await expect(zero).toHaveCount(0);
  mode = 'empty';
  await root.getByRole('button',{name:'Thử lại'}).click();
  await expect(stats.locator('span.tabular-nums')).toHaveText(['0','0','0','0']);
  await expect(zero).toBeVisible();
  console.log('PASS: catalog 404 has no false zeros or empty table; retry renders 7/7/5/2; filter, malformed response and genuine empty states match.');
} finally {
  await browser.close();
}
