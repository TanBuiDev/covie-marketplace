// Run against loopback fixture + two Next dev instances (before and after).
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import { createRequire } from 'node:module';
const {chromium}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const before=process.env.COVIE_PROMO_BASELINE||'http://127.0.0.1:34988',after=process.env.COVIE_PROMO_CANDIDATE||'http://127.0.0.1:34987';
for(const url of [before,after])assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const out=new URL('../../../../.local/promotion-review/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.COVIE_PLAYWRIGHT_CHROME?{executablePath:process.env.COVIE_PLAYWRIGHT_CHROME}:{})});
const metrics=[];
try{
 for(const width of [1490,390,320]){
  const snapshots=[];
  for(const [label,base] of [['before',before],['after',after]]){
   const ctx=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce',serviceWorkers:'block'});
   const pg=await ctx.newPage();const errors=[];pg.on('pageerror',e=>errors.push(String(e)));
   await pg.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await pg.addInitScript(()=>{
    window.lab={lcp:0,cls:0,blocking:0};
    for(const type of ['largest-contentful-paint','layout-shift','longtask'])try{new PerformanceObserver(list=>{for(const e of list.getEntries()){if(type==='largest-contentful-paint')window.lab.lcp=e.startTime;else if(type==='layout-shift'&&!e.hadRecentInput)window.lab.cls+=e.value;else if(type==='longtask')window.lab.blocking+=Math.max(0,e.duration-50)}}).observe({type,buffered:true})}catch{}
   });
   await pg.goto(base+'/categories',{waitUntil:'domcontentloaded',timeout:180000});
   const cards=pg.getByTestId('enterprise-product-card');await cards.first().waitFor({timeout:60000});assert.equal(await cards.count(),4);
   await cards.first().scrollIntoViewIfNeeded();await pg.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(img=>img.complete).map(img=>img.decode().catch(()=>{})))});
   const dimensions=await cards.evaluateAll(els=>els.map(el=>{
     const r=el.getBoundingClientRect(),im=el.querySelector('img').getBoundingClientRect(),fav=el.querySelector('[data-testid=product-favorite-btn]').getBoundingClientRect();
     return {w:r.width,h:r.height,imW:im.width,imH:im.height,favX:fav.left-r.left,favY:fav.top-r.top,overflow:el.scrollWidth-el.clientWidth}
   }));
   assert(dimensions.every(d=>d.overflow===0));assert(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const active=cards.first(),normal=cards.nth(1),expired=cards.nth(2),mismatch=cards.nth(3);
   if(label==='after'){
     assert.equal(await active.getAttribute('data-promotion'),'active');assert.equal(await pg.getByTestId('promo-ribbon').count(),1);
     assert.equal(await normal.getAttribute('data-promotion'),null);assert.equal(await expired.getAttribute('data-promotion'),null);assert.equal(await mismatch.getAttribute('data-promotion'),null);
     assert.match(await active.getByTestId('promo-percentage').innerText(),/25%/);const price=await active.getByTestId('promo-price-info').innerText();assert.match(price,/60\.000/);assert.match(price,/45\.000/);assert.match(price,/15\.000/);
     assert.equal(await active.getByTestId('card-view-product').getAttribute('href'),'/products/sale?location=location&variant=sale-v1');
     assert(await active.getByTestId('product-favorite-btn').isVisible());assert(await active.getByTestId('card-rating').isVisible());assert.match(await active.innerText(),/Cửa hàng mẫu QA/);
     const motion=await active.evaluate(e=>({t:getComputedStyle(e).transitionDuration,i:getComputedStyle(e.querySelector('img')).transitionDuration}));assert.equal(motion.t,'0s');assert.equal(motion.i,'0s');
     await active.screenshot({path:fileURLToPath(new URL('CoVie-uu-dai-'+width+'.png',out)),animations:'disabled'});
   }
   if(width===1490)await cards.nth(1).screenshot({path:fileURLToPath(new URL('CoVie-thuong-'+label+'.png',out)),animations:'disabled'});
   const lab=await pg.evaluate(()=>{const resources=performance.getEntriesByType('resource');const nav=performance.getEntriesByType('navigation')[0];return {...window.lab,domMs:nav.domContentLoadedEventEnd,jsBytes:resources.filter(r=>r.name.includes('.js')).reduce((a,r)=>a+r.encodedBodySize,0),cssBytes:resources.filter(r=>r.name.includes('.css')).reduce((a,r)=>a+r.encodedBodySize,0),imgRequests:resources.filter(r=>r.initiatorType==='img').length,jsRequests:resources.filter(r=>r.name.includes('.js')).length}});
   snapshots.push(dimensions);metrics.push({width,label,dimensions,lab});
   if(width===1490&&label==='after'){
    const href=await active.getByTestId('card-view-product').getAttribute('href');
    await active.getByTestId('card-view-product').click();await pg.waitForURL(base+href);
    const quote=pg.getByTestId('pdp-promo-price');await quote.waitFor({timeout:60000});assert.match(await quote.innerText(),/45\.000/);
    const selected=pg.getByRole('radio',{checked:true});assert.match(await selected.innerText(),/Hộp tiêu chuẩn/);
    await pg.getByRole('radio',{name:/Hộp khác/}).click();assert.equal(await pg.getByTestId('pdp-promo-price').count(),0);assert.match(await pg.getByTestId('pdp-active-price').innerText(),/30\.000/);
   }
   assert.deepEqual(errors,[]);await ctx.close();
  }
  for(let i=0;i<4;i++) {
   const a=snapshots[0][i],b=snapshots[1][i];for(const axis of ['w','h','imW','imH','favX','favY'])assert(Math.abs(a[axis]-b[axis])<=1.2,`${width}px card ${i}: ${axis} ${a[axis]} vs ${b[axis]}`);
  }
  console.log('PASS '+width+'px: source image, dimensions, exact price, normal/expired/mismatch unaffected, reduced motion, favorite/review/nav intact');
 }
 const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});
 const pg=await ctx.newPage();await pg.route('**/*',r=>new URL(r.request().url()).origin===after?r.continue():r.abort());
 await pg.goto(after+'/categories?q=expiry',{waitUntil:'domcontentloaded',timeout:120000});
 const active=pg.getByTestId('enterprise-product-card').first();await active.locator('[data-testid=promo-ribbon]').waitFor({timeout:8000});
 await active.hover();assert.notEqual(await active.evaluate(e=>getComputedStyle(e).transform),'none');
 await pg.clock.install();await pg.clock.fastForward(15000);
 await active.locator('[data-testid=promo-ribbon]').waitFor({state:'detached',timeout:18000});assert.equal(await active.getAttribute('data-promotion'),null);assert.match(await active.innerText(),/60\.000/);
 await ctx.close();console.log('PASS one-shot hover and automatic expired quote fallback');
 const tiny=await browser.newContext({viewport:{width:320,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 const seller=await tiny.newPage();await seller.route('**/*',r=>new URL(r.request().url()).origin===after?r.continue():r.abort());
 await seller.goto(after+'/sellers/merchant',{waitUntil:'domcontentloaded',timeout:120000});
 const card=seller.getByTestId('enterprise-product-card').filter({has:seller.getByTestId('promo-ribbon')}).first();await card.waitFor({timeout:60000});
 const geometry=await card.evaluate(e=>{
  const box=sel=>e.querySelector(sel).getBoundingClientRect(),p=box('[data-testid=promo-price-info]'),cta=box('[data-testid=card-view-product]'),r=box('[data-testid=promo-ribbon]'),f=box('[data-testid=product-favorite-btn]');
  return {w:e.getBoundingClientRect().width,over:e.scrollWidth-e.clientWidth,cta:cta.width,h:cta.height,priceTouchesCTA:p.right>=cta.left,ribbonTouchesFavorite:r.right>=f.left,ctaText:e.querySelector('[data-testid=card-view-product]').innerText};
 });
 assert(geometry.w<190);assert.equal(geometry.over,0);assert.equal(geometry.priceTouchesCTA,false);assert.equal(geometry.ribbonTouchesFavorite,false);assert(geometry.cta>=44&&geometry.h>=44);assert.equal(geometry.ctaText,'Xem');
 await card.screenshot({path:fileURLToPath(new URL('CoVie-uu-dai-seller-320.png',out)),animations:'disabled'});await tiny.close();
 console.log('PASS actual seller 2-column 320px promotion card: exact 44px CTA, no ribbon or price overlap');

 await writeFile(new URL('perf-metrics.json',out),JSON.stringify(metrics,null,2));
}finally{await browser.close()}
