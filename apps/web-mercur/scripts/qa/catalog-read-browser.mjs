import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const origin=process.env.COVIE_RECOVERY_ORIGIN||'http://127.0.0.1:35042', api='http://127.0.0.1:35041';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const browser=await chromium.launch({headless:true,executablePath:[chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync)});
try{
 const ctx=await browser.newContext({viewport:{width:1490,height:900},serviceWorkers:'block',extraHTTPHeaders:{'X-Forwarded-For':'203.0.113.25'}});
 const page=await ctx.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort());
 const reset=()=>fetch(api+'/qa/reset'),report=()=>fetch(api+'/qa/report').then(r=>r.json());
 const reqs=(rows,suffix)=>rows.filter(r=>r.path==='/api/v1'+suffix);
 const grid=page.getByTestId('catalog-product-grid'),recovery=()=>page.locator('#main-content').getByTestId('catalog-read-recovery');
 const retry=()=>recovery().getByTestId('catalog-retry');
 async function go(path){await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:120000});}
 async function ready(path='/categories'){await go(path);await expect(grid).toBeVisible({timeout:60000});}
 await reset();await ready('/categories/cong-nghe?sort=PRICE_ASC&page=2');
 await expect(grid.getByTestId('enterprise-product-card')).toHaveCount(24);
 await expect(page.getByTestId('nav-cat-cong-nghe')).toBeVisible();
 await page.waitForLoadState('networkidle',{timeout:30000});
 await page.getByTestId('nav-cat-cong-nghe').focus();
 await page.getByTestId('nav-cat-cong-nghe').press('ArrowDown');
 await expect(page.getByTestId('nav-cat-cong-nghe')).toHaveAttribute('aria-expanded','true');
 await expect(page.getByTestId('megamenu-card-qa-both-child')).toBeVisible();
 await expect(page.getByTestId('megamenu-card-qa-service-child')).toBeVisible();
 let req=await report();
 for(const endpoint of ['/categories/tree','/location-areas/browse','/catalog/items','/catalog/items/ratings'])assert.equal(reqs(req,endpoint).length,1,endpoint);
 assert.equal(reqs(req,'/catalog/items')[0].xff,'203.0.113.25');assert(req.filter(r=>r.path.startsWith('/api/v1/catalog/')||r.path.includes('/categories/tree')).every(r=>!r.hasCookie&&!r.hasAuth));
 assert.equal(reqs(req,'/catalog/items').some(r=>r.query.includes('page=2')&&r.query.includes('sort=PRICE_ASC')),true);
 assert.equal(reqs(req,'/categories').length,0);assert(!req.some(r=>r.path.match(/\/catalog\/items\/[^/]+\/reviews$/)));
 await reset();await ready('/categories?q=short&page=2');req=await report();assert.equal(reqs(req,'/catalog/items').length,2);assert(reqs(req,'/catalog/items').every(x=>x.query.includes('page=2')));
 await reset();await go('/categories?q=manual&sort=PRICE_ASC&page=2');
 await expect(recovery()).toBeVisible({timeout:60000});await expect(recovery()).toHaveAttribute('data-read-kind','rate-limit');assert.equal(await page.getByTestId('plp-empty-state').count(),0);
 assert.match(page.url(),/q=manual&sort=PRICE_ASC&page=2/);await expect(retry()).toBeEnabled({timeout:6000});
 await retry().focus();await retry().press('Enter');await expect(grid).toBeVisible({timeout:60000});
 assert.match(page.url(),/q=manual&sort=PRICE_ASC&page=2/);await expect(page.locator('#main-content h1')).toBeFocused({timeout:3000});
 req=await report();assert.equal(reqs(req,'/catalog/items').length,2);assert(reqs(req,'/catalog/items').every(x=>x.query.includes('page=2')&&x.query.includes('sort=PRICE_ASC')));
 await reset();await go('/categories?q=persistent&page=2');
 await expect(recovery()).toHaveAttribute('data-read-kind','rate-limit',{timeout:60000});await expect(retry()).toBeEnabled({timeout:6000});await retry().focus();await retry().press('Enter');await expect(retry()).toBeFocused();
 await expect(recovery()).toHaveAttribute('data-read-kind','rate-limit');assert.equal(await grid.count(),0);await expect.poll(async()=>reqs(await report(),'/catalog/items').length).toBe(2);await expect(retry()).toHaveAttribute('aria-disabled','true');
 for(const q of ['server-persistent','malformed','invalid']){
  await reset();await go('/categories?q='+q);await expect(recovery()).toBeVisible({timeout:60000});assert.equal(await page.getByTestId('plp-empty-state').count(),0);assert.equal(reqs(await report(),'/catalog/items').length,q==='server-persistent'?2:1);
 }
 await reset();await ready('/categories?q=server-once');assert.equal(reqs(await report(),'/catalog/items').length,2);
 await reset();await go('/categories?q=empty');await expect(page.getByTestId('plp-empty-state')).toBeVisible({timeout:60000});assert.equal(await recovery().count(),0);
 await reset();await go('/categories?page=999');await expect(grid).toBeVisible({timeout:60000});await page.waitForURL('**/categories?page=3');await expect(grid.getByTestId('enterprise-product-card')).toHaveCount(3);
 await reset();await fetch(api+'/qa/tree?mode=persistent');await go('/categories/cong-nghe');
 await expect(recovery()).toBeVisible({timeout:60000});assert.equal(reqs(await report(),'/catalog/items').length,0);
 await reset();await go('/products/qa-failed');await expect(recovery()).toBeVisible({timeout:60000});
 await reset();await go('/products/qa-1');await expect(page.getByRole('heading',{name:'Sản phẩm QA 1',exact:true})).toBeVisible({timeout:60000});
 assert.equal(reqs(await report(),'/catalog/items/qa-1').length,1,'metadata+PDP must share one request');
 await reset();await go('/deals?merchantId=manual');await expect(recovery()).toBeVisible({timeout:60000});
 const search=page.getByRole('searchbox',{name:'Tìm ưu đãi'});await search.fill('QA sale');
 await expect(retry()).toBeEnabled({timeout:6000});await retry().click();await expect(page.getByTestId('deals-product-grid')).toBeVisible({timeout:60000});await expect(search).toHaveValue('QA sale');
 assert.equal(reqs(await report(),'/catalog/deals').length,2);
 for(const mode of ['persistent','malformed','invalid']){
  await reset();await go('/deals?merchantId='+mode);await expect(recovery()).toBeVisible({timeout:60000});assert.equal(await page.getByTestId('deals-empty').count(),0);assert.equal(await page.getByTestId('deals-disabled').count(),0);
 }
 await reset();await go('/deals?merchantId=empty');await expect(page.getByTestId('deals-empty')).toBeVisible({timeout:60000});
 await reset();await go('/deals?merchantId=disabled');await expect(page.getByTestId('deals-disabled')).toBeVisible({timeout:60000});
 assert.deepEqual(errors,[]);
 console.log('PASS browser: one aggregate call, request-local metadata dedup, exact attribution, 429 auto/manual cooldown, persistent 429, 5xx, malformed, empty, page clamp, product and deals. No browser writes.');
 await ctx.close();
}finally{await browser.close()}
