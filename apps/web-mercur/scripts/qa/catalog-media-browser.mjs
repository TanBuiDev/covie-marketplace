// Start catalog-media-fixture.mjs, point local Next dev/start at its port.
// This also works on the larger independent loopback catalog fixture with the same QA IDs.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const base=process.env.COVIE_MEDIA_CANDIDATE||'http://127.0.0.1:34998',before=process.env.COVIE_MEDIA_BASELINE;
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const out=new URL('../../../../.local/catalog-media-review/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.COVIE_PLAYWRIGHT_CHROME?{executablePath:process.env.COVIE_PLAYWRIGHT_CHROME}:{})});
async function make(base,width,dark=false,motion='reduce'){
 const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:dark?'dark':'light',reducedMotion:motion,serviceWorkers:'block'});const pg=await ctx.newPage(),errors=[];
 pg.on('pageerror',e=>errors.push(String(e)));
 await pg.route('**/*',r=>new URL(r.request().url()).origin===base&&r.request().method()==='GET'?r.continue():r.abort());
 if(dark)await pg.addInitScript(()=>document.documentElement?.classList.add('dark'));
 return {ctx,pg,errors};
}
async function metrics(img){
 await img.scrollIntoViewIfNeeded();await img.evaluate(async el=>{await el.decode();});
 return await img.evaluate(el=>{
  const css=getComputedStyle(el),b=el.getBoundingClientRect(),w=el.naturalWidth,h=el.naturalHeight,parent=el.parentElement.getBoundingClientRect();
  const scale=css.objectFit==='cover'?Math.max(b.width/w,b.height/h):Math.min(b.width/w,b.height/h);
  const paintedW=w*scale,paintedH=h*scale,paintedX=b.left+(b.width-paintedW)/2,paintedY=b.top+(b.height-paintedH)/2;
  return {fit:css.objectFit,background:css.backgroundColor,blend:css.mixBlendMode,filter:css.filter,transform:css.transform,raw:el.getAttribute('src'),src:el.currentSrc,nw:w,nh:h,rect:b.toJSON(),parent:parent.toJSON(),
   painted:{x:paintedX,y:paintedY,w:paintedW,h:paintedH},retained:Math.min(b.width,paintedW)*Math.min(b.height,paintedH)/(paintedW*paintedH)};
 });
}
function verify(m) {
 assert.equal(m.fit,'contain');assert.equal(m.background,'rgb(255, 255, 255)');assert.equal(m.blend,'normal');assert.equal(m.filter,'none');assert(['none','matrix(1, 0, 0, 1, 0, 0)'].includes(m.transform));
 assert(m.nw>0&&m.nh>0);assert(Math.abs(m.painted.w/m.painted.h-m.nw/m.nh)<.0001);assert(m.retained>.9999);
 assert(m.painted.x>=m.parent.x-.25&&m.painted.x+m.painted.w<=m.parent.right+.25&&m.painted.y>=m.parent.y-.25&&m.painted.y+m.painted.h<=m.parent.bottom+.25);
}
const ids=['qa-food-tall','qa-appliance','qa-keyboard','qa-roast-wide','qa-alpha','qa-service','qa-service-tall','qa-fallback-service','qa-local'];
try{
 for(const width of [1490,390,320]){
  const {ctx,pg,errors}=await make(base,width);await pg.goto(base+'/categories',{waitUntil:'domcontentloaded',timeout:120000});
  const grid=pg.getByTestId('catalog-product-grid');await grid.waitFor({timeout:60000});
  const cardFor=id=>grid.getByTestId('enterprise-product-card').filter({has:pg.locator('a[href^="/products/'+id+'"]')}).first();
  const records=[];
  for(const id of ids){
   const card=cardFor(id),img=card.locator('[data-catalog-media="card"]');await img.waitFor();const m=await metrics(img);verify(m);records.push(m);
   // Article media frame stays 4:3; image padding and promo wave reside within.
   const f=await card.locator('[data-catalog-media-frame=card]').boundingBox();assert(Math.abs(f.width/f.height-4/3)<.01);
   if(!id.startsWith('qa-fallback')&&id!=='qa-local')assert.match(m.raw,new RegExp('/api/v1/catalog/items/'+id+'/images/'));
   if(id==='qa-food-tall'){
    await expect(card.getByTestId('promo-ribbon')).toBeVisible();await expect(card.getByTestId('promo-percentage')).toBeVisible();assert(m.rect.bottom<=m.parent.bottom-9);
    await card.hover();const after=await metrics(img);assert.equal(after.transform,'none');
    await card.screenshot({path:fileURLToPath(new URL('promo-'+width+'.png',out)),animations:'disabled'});
   }
  }
  const editor=cardFor('qa-editorial');
  if(await editor.count()){
   const editorial=await metrics(editor.locator('[data-catalog-media=card]'));assert.equal(editorial.fit,'cover');assert(editorial.retained>.97);
  }
  assert(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const popular=pg.getByTestId('plp-popular-rail').locator('[data-catalog-media="popular"]').first();if(await popular.count())verify(await metrics(popular));
  if(before&&width===1490){
   assert(['127.0.0.1','localhost'].includes(new URL(before).hostname));
   const old=await make(before,width);await old.pg.goto(before+'/categories',{waitUntil:'domcontentloaded',timeout:120000});
   const first=old.pg.getByTestId('catalog-product-grid').getByTestId('enterprise-product-card').first();
   const m=await metrics(first.locator('img'));assert(m.retained<.6);assert.equal(m.raw,records[0].raw);
   const prior=await first.locator('img').boundingBox(),newFrame=await cardFor('qa-food-tall').locator('[data-catalog-media-frame=card]').boundingBox();
   assert(Math.abs(prior.width-newFrame.width)<1&&Math.abs(prior.height-newFrame.height)<1);
   await first.screenshot({path:fileURLToPath(new URL('before-promo-1490.png',out)),animations:'disabled'});await old.ctx.close();
  }
  await pg.goto(base+'/products/qa-alpha',{waitUntil:'domcontentloaded',timeout:120000});
  await pg.waitForLoadState('networkidle',{timeout:30000});
  const main=pg.locator('[data-catalog-media="gallery"]');verify(await metrics(main));assert.equal(await pg.locator('[data-catalog-media=thumbnail]').count(),4);
  assert(await pg.locator('[data-catalog-media=thumbnail]').evaluateAll(els=>els.every(el=>getComputedStyle(el).opacity==='1'&&getComputedStyle(el.closest('button')).opacity==='1')));
  for(let i=1;i<=4;i++){const btn=pg.getByRole('button',{name:'Xem ảnh '+i,exact:true});const expected=await btn.locator('img').getAttribute('src');await btn.click();await expect(main).toHaveAttribute('src',expected);verify(await metrics(main));assert.equal(await main.getAttribute('loading'),'eager');}
  await pg.getByRole('button',{name:/Phóng to ảnh/}).click();const dialog=pg.getByRole('dialog');await expect(dialog).toBeVisible();
  const zoom=dialog.locator('[data-catalog-media="zoom"]');verify(await metrics(zoom));await dialog.getByRole('button',{name:'Phóng to hơn'}).click();assert.notEqual(await zoom.evaluate(e=>getComputedStyle(e).transform),'none');
  await pg.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(pg.getByRole('button',{name:/Phóng to ảnh/})).toBeFocused();
  await pg.goto(base+'/categories?q=broken',{waitUntil:'domcontentloaded',timeout:120000});
  const broken=pg.getByTestId('catalog-product-grid').locator('[data-catalog-media=card]').first();await expect(broken).toHaveAttribute('data-media-unavailable','true',{timeout:60000});assert.match((await metrics(broken)).raw,/catalog-image-unavailable\.svg$/);
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS '+width+'px: full source containment, no distortion/hover crop, original URLs, fixed frame, gallery/thumbs/zoom, fallback');
 }
 const dark=await make(base,390,true,'no-preference');await dark.pg.goto(base+'/categories',{waitUntil:'domcontentloaded'});await dark.pg.waitForLoadState('networkidle',{timeout:30000});
 if(!(await dark.pg.locator('html').evaluate(el=>el.classList.contains('dark'))))await dark.pg.getByRole('button',{name:/Chuyển sang giao diện tối/}).click();
 await expect(dark.pg.locator('html')).toHaveClass(/dark/);
 const darkImage=dark.pg.getByTestId('catalog-product-grid').locator('[data-catalog-media=card]').first();verify(await metrics(darkImage));await darkImage.hover();verify(await metrics(darkImage));
 await dark.ctx.close();console.log('PASS neutral image stage in dark theme and no automatic image zoom with motion allowed');
 const retail=await make(base,320);
 await retail.pg.goto(base+'/deals',{waitUntil:'domcontentloaded',timeout:120000});
 const promo=retail.pg.getByTestId('deals-product-grid').locator('[data-catalog-media=card]').first();await promo.waitFor({timeout:60000});verify(await metrics(promo));
 await retail.pg.goto(base+'/sellers/qa-merchant',{waitUntil:'domcontentloaded',timeout:120000});
 const sellerCards=retail.pg.locator('#catalog [data-catalog-media=card]');await sellerCards.first().waitFor({timeout:60000});verify(await metrics(sellerCards.first()));
 assert(await retail.pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await retail.ctx.close();console.log('PASS actual Deals and merchant shop card at 320px');
 if(process.env.COVIE_MEDIA_SELLER_FIXTURE==='1'){
  const seller=await make(base,390);await seller.ctx.addCookies([{name:'qa_media_session',value:'synthetic',url:base}]);
  await seller.pg.goto(base+'/seller/catalog/qa-alpha',{waitUntil:'domcontentloaded',timeout:120000});
  const imgs=seller.pg.locator('[data-catalog-media=seller-preview]');
  await expect(imgs).toHaveCount(4,{timeout:60000});
  for(const img of await imgs.all()){const v=await metrics(img);verify(v);assert.match(v.raw,/^\/api\/v1\/merchants\/qa-merchant\/catalog-items\/qa-alpha\/images\//);}
  assert.deepEqual(seller.errors,[]);await seller.ctx.close();console.log('PASS actual seller upload preview (authenticated mock scope, original private-route URLs, no writes)');
 }

}finally{await browser.close()}
