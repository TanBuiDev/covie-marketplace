// Browser regression against approved loopback-only isolated storefront/API.
// No mutation or payment actions. Requires the actual promotion fixture or equivalent active demo offers.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = process.env.COVIE_PLAYWRIGHT_PACKAGE_JSON
  ? createRequire(process.env.COVIE_PLAYWRIGHT_PACKAGE_JSON)
  : createRequire(new URL('../../../web/package.json', import.meta.url));
const {chromium}=require('@playwright/test');
const base=process.env.COVIE_TEST_STOREFRONT||'http://127.0.0.1:34977';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname),'loopback only');
const out = new URL('../../../../.local/promotion-review/', import.meta.url);
await mkdir(out,{recursive:true});
const capture = (page,name) => page.screenshot({path:fileURLToPath(new URL(name,out)),animations:'disabled'});
const browser=await chromium.launch({headless:true,...(process.env.COVIE_PLAYWRIGHT_CHROME?{executablePath:process.env.COVIE_PLAYWRIGHT_CHROME}:{})});
const errors=[];
try {
  const ctx=await browser.newContext({viewport:{width:1490,height:1400},reducedMotion:'no-preference',serviceWorkers:'block'});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    return u.origin===base?r.continue():r.abort();
  });
  await page.goto(base+'/categories',{waitUntil:'domcontentloaded',timeout:180000});
  const all=page.getByTestId('nav-cat-all'),deals=page.getByTestId('nav-cat-deals'),resale=page.getByTestId('nav-cat-resale');
  const indicator=page.getByTestId('nav-sliding-indicator'),panel=page.getByTestId('enterprise-mega-menu');
  const menuCategory=page.locator('[data-testid^="nav-cat-"][aria-expanded]').first();
  const waitKey=async key=>await page.waitForFunction(k=>document.querySelector('[data-testid=nav-sliding-indicator]')?.dataset.activeKey===k,key);
  if(await menuCategory.count()){
    // Next server markup can be visible before its pointer handlers hydrate.
    for(let i=0;i<10 && !(await panel.isVisible());i++){
      await all.hover();
      await menuCategory.hover();
      await panel.waitFor({state:'visible',timeout:900}).catch(()=>{});
    }
    await panel.waitFor({state:'visible',timeout:5000});
  } else {
    await all.hover();
    await waitKey('__all__');
  }
  await deals.hover();
  await waitKey('__deals__');
  await panel.waitFor({state:'detached'});
  await page.waitForFunction(()=> {
    const a=document.querySelector('[data-testid=nav-cat-deals] .covie-nav-label')?.getBoundingClientRect();
    const b=document.querySelector('[data-testid=nav-sliding-indicator]')?.getBoundingClientRect();
    return a&&b&&Math.abs(a.left-b.left)<2&&Math.abs(a.width-b.width)<2;
  });
  await page.locator('header').first().screenshot({path:fileURLToPath(new URL('CoVie-uu-dai-underline.png',out)),animations:'disabled'});
  await resale.hover();await waitKey('__resale__');
  await all.focus();await page.keyboard.press('Tab');await waitKey('__deals__');
  assert(await deals.evaluate(e=>document.activeElement===e));
  await page.keyboard.press('Enter');
  await page.waitForURL(base+'/deals');
  await page.mouse.move(15,900);
  await page.waitForFunction(()=>document.querySelector('[data-testid=nav-cat-deals]')?.getAttribute('aria-current')==='page');
  await waitKey('__deals__');
  const grid=page.getByTestId('deals-product-grid');
  const campaign=page.getByTestId('deals-campaign-grid');
  await grid.waitFor({timeout:45000});
  const feed=await page.evaluate(async()=>await fetch('/api/v1/catalog/deals').then(r=>r.json()));
  assert(feed.enabled);
  const expected=new Set(feed.offers.filter(o=>o.deal.kind==='SALE').flatMap(o=>o.productCards.filter(p=>p.promotion&&p.type==='PRODUCT').map(p=>p.id)));
  const cards=grid.getByTestId('enterprise-product-card');
  assert(expected.size>0,'fixture must supply active priced items');
  assert.equal(await cards.count(),expected.size);
  assert.equal(await campaign.locator('article').count(),feed.offers.length);
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-testid=deals-product-grid] [data-testid=enterprise-product-card] img')].every(i=>i.complete&&i.naturalWidth>0));
  const links=await cards.evaluateAll(els=>els.map(e=>e.querySelector('a[href^="/products/"]')?.getAttribute('href')));
  for(const href of links){assert(href);const u=new URL(href,base);assert(u.searchParams.has('location'));assert(u.searchParams.has('variant'));}
  await page.evaluate(()=>document.activeElement?.blur());
  await capture(page,'CoVie-uu-dai-desktop.png');
  await grid.screenshot({path:fileURLToPath(new URL('CoVie-uu-dai-products.png',out)),animations:'disabled'});
  const filterGroup=page.getByRole('group',{name:'Loại ưu đãi'});
  await filterGroup.getByRole('button',{name:'Giảm giá theo giờ'}).click();
  assert.equal(await cards.count(),expected.size);
  await filterGroup.getByRole('button',{name:'Voucher cửa hàng'}).click();
  assert.equal(await grid.count(),0);
  const vouchers=feed.offers.filter(o=>o.deal.kind==='VOUCHER').length;
  assert.equal(await campaign.locator('article').count(),vouchers);
  await filterGroup.getByRole('button',{name:'Tất cả',exact:true}).click();
  const search=page.getByRole('searchbox',{name:'Tìm ưu đãi'});
  await search.fill('should-not-match-123');
  await page.getByTestId('deals-empty').waitFor();
  await page.getByRole('button',{name:'Xóa bộ lọc'}).click();
  await grid.waitFor();
  await search.fill(feed.offers.find(o=>o.deal.kind==='SALE').productCards.find(p=>p.promotion).name);
  await grid.waitFor();assert((await cards.count())>=1);
  // Simulate an unavailable/disabled API only through the isolated browser.
  await page.route('**/api/v1/catalog/deals',r=>r.fulfill({status:200,json:{enabled:false,offers:feed.offers,serverNow:new Date().toISOString()}}));
  await page.reload();await page.getByTestId('deals-disabled').waitFor();
  assert.equal(await grid.count(),0);assert.equal(await campaign.count(),0);
  await page.unroute('**/api/v1/catalog/deals');
  await page.route('**/api/v1/catalog/deals',r=>r.fulfill({status:200,json:{enabled:true,offers:[],serverNow:new Date().toISOString()}}));
  await page.reload();await page.getByTestId('deals-empty').waitFor();assert.equal(await grid.count(),0);
  await page.unroute('**/api/v1/catalog/deals');
  await ctx.close();
  const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const p=await mobile.newPage();p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.goto(base+'/categories',{waitUntil:'domcontentloaded',timeout:120000});
  for(let i=0;i<10 && !(await p.getByTestId('mobile-nav-deals').isVisible());i++){
    await p.getByTestId('mobile-menu-trigger').click();
    await p.getByTestId('mobile-nav-deals').waitFor({state:'visible',timeout:900}).catch(()=>{});
  }
  await p.getByTestId('mobile-nav-deals').click();
  await p.waitForURL(base+'/deals');await p.getByTestId('deals-product-grid').waitFor();
  assert.equal(await p.getByTestId('deals-product-grid').getByTestId('enterprise-product-card').count(),expected.size);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
  await capture(p,'CoVie-uu-dai-mobile.png');
  await mobile.close();
  assert.deepEqual(errors,[]);
  console.log('PASS real API: '+expected.size+' active priced product(s), desktop underline/menu close, keyboard, current route, conditional filters, exact variant/location links, no fabricated disabled/empty products, mobile tap/no overflow');
} finally {
  await browser.close();
}
