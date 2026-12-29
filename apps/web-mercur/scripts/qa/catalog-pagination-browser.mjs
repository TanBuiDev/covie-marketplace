// Start the pagination fixture, then run Next with COVIE_API_INTERNAL_URL pointing at the fixture.
// Example from apps/web-mercur: node scripts/qa/catalog-pagination-fixture.mjs
// COVIE_API_INTERNAL_URL=http://127.0.0.1:34876 next dev --webpack -H 127.0.0.1 -p 34877
// node scripts/qa/catalog-pagination-browser.mjs
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const base=process.env.COVIE_TEST_STOREFRONT||'http://127.0.0.1:34877';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname),'test on loopback only');
const out=new URL('../../../../.local/pagination-review/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.COVIE_PLAYWRIGHT_CHROME?{executablePath:process.env.COVIE_PLAYWRIGHT_CHROME}:{})});
try{
 for(const width of [1490,390,320]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await page.goto(base+'/categories?listingKind=RESALE&sort=PRICE_DESC',{waitUntil:'domcontentloaded',timeout:180000});
  const nav=page.getByTestId('catalog-pagination'),grid=page.getByTestId('catalog-product-grid'),cards=grid.getByTestId('enterprise-product-card');
  const waitPage=async n=>{await nav.locator('[aria-current="page"]').filter({hasText:new RegExp('^'+n+'$')}).waitFor({timeout:45000})};
  await waitPage(1);assert.equal(await cards.count(),24);assert(await nav.getByRole('button',{name:'Trang trước'}).isDisabled());
  if(width===1490){
   const ys=await cards.evaluateAll(entries=>entries.map(el=>Math.round(el.getBoundingClientRect().top)));
   assert.deepEqual([...new Set(ys)].map(y=>ys.filter(x=>x===y).length),[4,4,4,4,4,4]);
  }
  assert(await cards.first().innerText().then(t=>t.includes('242')));assert.match(await page.getByTestId('plp-result-count').innerText(),/1–24.*242/);
  await nav.getByRole('link',{name:'Trang 5',exact:true}).click();await waitPage(5);
  assert.equal(await cards.count(),24);assert(await cards.first().innerText().then(t=>t.includes('146')));
  const url=new URL(page.url());assert.equal(url.searchParams.get('listingKind'),'RESALE');assert.equal(url.searchParams.get('sort'),'PRICE_DESC');
  assert.equal(await nav.getByText('…',{exact:true}).count(),2);
  assert(await nav.evaluate(n=>n.scrollWidth<=document.documentElement.clientWidth));
  await nav.scrollIntoViewIfNeeded();await nav.screenshot({path:fileURLToPath(new URL('CoVie-phan-trang-'+width+'.png',out))});
  await nav.getByRole('link',{name:'Trang sau'}).focus();await page.keyboard.press('Enter');await waitPage(6);
  await nav.getByRole('link',{name:'Trang trước'}).click();await waitPage(5);
  await nav.getByRole('link',{name:'Trang 11',exact:true}).click();await waitPage(11);
  assert.equal(await cards.count(),2);assert.match(await page.getByTestId('plp-result-count').innerText(),/241–242.*242/);
  assert(await nav.getByRole('button',{name:'Trang sau'}).isDisabled());await ctx.close();assert.deepEqual(errors,[]);
  console.log('PASS '+width+'px: 24 cards, direct jump, filters retained, ellipsis, keyboard next, prev, genuine final 2/242');
 }
 const ctx=await browser.newContext({viewport:{width:1490,height:900}}),page=await ctx.newPage();
 await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const goto=async u=>{await page.goto(base+u,{waitUntil:'domcontentloaded',timeout:120000})};
 await goto('/categories/cong-nghe?page=999&sort=NEWEST');await page.waitForURL('**/categories/cong-nghe?page=3&sort=NEWEST');
 assert.equal(await page.getByTestId('catalog-product-grid').getByTestId('enterprise-product-card').count(),2);
 await page.getByTestId('plp-sort-btn').click();await page.getByRole('option',{name:'Giá niêm yết: cao đến thấp'}).click();
 await page.waitForURL('**/categories/cong-nghe?sort=PRICE_DESC');assert.match(await page.getByTestId('plp-result-count').innerText(),/1–24.*50/);
 await goto('/categories/man-hinh?cursor=obsolete');await page.waitForURL(u=>u.pathname==='/categories/man-hinh'&&!u.searchParams.has('cursor'));
 assert.match(await page.getByTestId('plp-result-count').innerText(),/1–24.*50/);
 await goto('/categories?q=no-match&page=999');await page.waitForURL('**/categories?q=no-match');await page.getByTestId('plp-empty-state').waitFor();assert.equal(await page.getByTestId('catalog-pagination').count(),0);
 await ctx.close();console.log('PASS parent subtree, leaf, out-of-range canonicalization, filter reset, old cursor, no results');
}finally{await browser.close()}
