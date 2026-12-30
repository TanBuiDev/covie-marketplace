#!/usr/bin/env node
/**
 * Independent browser regression of public media recovery through the real
 * production Next category/PDP routes. Synthetic loopback read-only API.
 * Build with COVIE_API_INTERNAL_URL=http://127.0.0.1:18981.
 * No live CoVie, user session, external network, writes or real orders.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync,readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const origin='http://127.0.0.1:13901',api='http://127.0.0.1:18981',marker='covie-media-recovery-qa';
const category='/categories/bach-hoa-do-gia-dung';
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const executablePath=[process.env.COVIE_PLAYWRIGHT_CHROME,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jkFEAAAAASUVORK5CYII=','base64');
const merchant={id:randomUUID(),name:'QA synthetic shop',slug:'qa-media-shop',status:'ACTIVE'};
const locationId=randomUUID(),loc={id:locationId,name:'QA branch',addressText:'Synthetic only',pickupEnabled:true,sellerDeliveryEnabled:true};
const taxonomy={id:randomUUID(),slug:'bach-hoa-do-gia-dung',name:'QA household category',catalogType:'BOTH',sortOrder:0,children:[]};
const money=amount=>({amount,currency:'VND'});
function product(i,behavior='ok',second=null) {
 const id=randomUUID(),mediaId=randomUUID();
 const url='/api/v1/catalog/items/'+id+'/images/'+mediaId;
 const media=[{id:mediaId,url,contentType:'image/png'}];
 if(second!==null){const id2=randomUUID();media.push({id:id2,url:'/api/v1/catalog/items/'+id+'/images/'+id2,contentType:'image/png'});}
 if(behavior==='missing')media.length=0;
 if(behavior==='signed'){delete media[0].id;media[0].url=url+'?signature=synthetic';}
 if(behavior==='foreign'){delete media[0].id;media[0].url='https://qa-blocked.invalid/'+mediaId+'.png';}
 const priceFrom=money(94000+i),variantId=randomUUID(),offerId=randomUUID();
 return {behavior,second,id,mediaId,url,name:'QA household product '+i,slug:id,type:'PRODUCT',listingKind:'STANDARD',categoryId:taxonomy.id,merchant,priceFrom,
   media,primaryMedia:media[0],primaryImageUrl:media[0]?.url,variantId,variantName:'QA sample',locationId,inStock:true,resolvedLocation:loc,
   variants:[{id:variantId,name:'QA sample',defaultVariant:true,optionValueIds:[],offer:{locationVariantId:offerId,available:true,price:priceFrom,stockQuantity:3}}]};
}
let scenario;
function createScenario(behaviors,second=null){
 const rows=behaviors.map((b,i)=>product(i+1,b,i===0?second:null));
 const media=new Map();
 for(const r of rows){if(r.media[0]&&!r.media[0].url.startsWith('https:'))media.set(r.url,r.behavior);if(r.media[1])media.set(r.media[1].url,r.second);}
 scenario={rows,media,counts:new Map(),http:[],browser:[],writes:[],external:[],errors:[]};
 return scenario;
}
function hit(s,path){return s.browser.filter(x=>x.path===path);}
function json(r,status,data){r.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});r.end(JSON.stringify(data));}
const server=createServer((req,res)=>{
 const u=new URL(req.url,api),p=u.pathname,s=scenario;
 if(p==='/api/v1/qa-media-recovery-fixture')return json(res,200,{marker});
 if(req.method!=='GET'){s?.writes.push(req.method+' '+p);return json(res,405,{error:{code:'READ_ONLY_FIXTURE'}});}
 if(s?.media.has(p)){
  const n=(s.counts.get(p)||0)+1;s.counts.set(p,n);
  const mode=s.media.get(p);
  const status=mode==='persistent-404'?404:mode==='persistent-403'||mode==='signed'?403:mode==='persistent-503'?503:n===1&&mode==='once-503'?503:n===1&&mode==='once-429'?429:200;
  s.http.push({path:p,query:u.search,method:req.method,status,at:Date.now()});
  if(status===200){res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});return res.end(png);}
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...(status===429?{'Retry-After':'2'}:{})});
  return res.end(JSON.stringify({error:{code:status===429?'RATE_LIMITED':status===404?'RESOURCE_NOT_FOUND':status===403?'FORBIDDEN':'UNAVAILABLE'}}));
 }
 if(p==='/api/v1/categories/tree')return json(res,200,[taxonomy]);
 if(p==='/api/v1/location-areas/browse')return json(res,200,[]);
 if(p==='/api/v1/catalog/items'){
  const q=u.searchParams.get('q');const rows=q==='empty'?[]:s.rows;
  return json(res,200,{page:{items:rows,pageNumber:1,pageSize:24,totalItems:rows.length,totalPages:rows.length?1:0,hasMore:false,nextCursor:null,
   discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||new Date().toISOString()):null}});
 }
 if(p.endsWith('/ratings'))return json(res,200,{});
 if(p.endsWith('/reviews'))return json(res,200,{items:[],rating:{reviewCount:0,averageRating:0}});
 if(p.endsWith('/suggestions'))return json(res,200,[]);
 if(p.endsWith('/catalog/deals'))return json(res,200,{enabled:false,offers:[]});
 if(p.endsWith('/storefront/cms'))return json(res,200,{blocks:[],seo:{}});
 if(p==='/api/v1/me'||p==='/api/v1/session')return json(res,401,{error:{code:'AUTH_REQUIRED'}});
 if(/^\/api\/v1\/catalog\/items\/[^/]+$/.test(p)){
  const row=s.rows.find(x=>p.endsWith('/'+x.id));return json(res,row?200:404,row||{error:{code:'RESOURCE_NOT_FOUND'}});
 }
 return json(res,200,[]);
});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const image=(page,i=0)=>page.getByTestId('catalog-product-grid').getByTestId('enterprise-product-card').nth(i).locator('img[data-catalog-media=card]');
const frame=(page,i=0)=>page.getByTestId('catalog-product-grid').getByTestId('enterprise-product-card').nth(i).locator('[data-catalog-media-frame=card]');
let browser,frontend,logs='';
async function context(s,width=1490,height=900,dark=false) {
 const ctx=await browser.newContext({viewport:{width,height},colorScheme:dark?'dark':'light',reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.route('**/*',async r=>{
  const request=r.request(),u=new URL(request.url());
  if(u.origin!==origin){s.external.push({url:request.url(),at:Date.now()});return r.abort();}
  if(request.method()!=='GET')return r.abort();
  if(s.media.has(u.pathname)){
   s.browser.push({path:u.pathname,query:u.search,at:Date.now(),resource:request.resourceType()});
   if(s.media.get(u.pathname)==='offline-once'&&hit(s,u.pathname).length===1)return r.abort('internetdisconnected');
  }
  return r.continue();
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>s.errors.push(e.message));

 return {ctx,page};
}
async function go(page,url=category){await page.goto(origin+url,{waitUntil:'domcontentloaded',timeout:60000});}
async function grid(page,n){await expect(page.getByTestId('catalog-product-grid').getByTestId('enterprise-product-card')).toHaveCount(n,{timeout:45000});}
async function unavailable(img){
 await expect(img).toHaveAttribute('data-media-unavailable','true',{timeout:12000});
}
async function decoded(img,url,timeout=45000) {
 await expect.poll(async()=>{
  try{return await img.evaluate((el,path)=>el.complete&&el.naturalWidth>0&&new URL(el.currentSrc,location.href).pathname===path&&!el.hasAttribute('data-media-unavailable'),url);}
  catch{return false;}
 },{timeout,intervals:[100,200,350,500]}).toBe(true);
}
async function pageWidth(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No viewport overflow');}
async function layout(page,i){
 const b=await frame(page,i).boundingBox();assert.ok(b&&Math.abs(b.width/b.height-4/3)<.015,'Fixed 4:3 frame');
 const fit=await image(page,i).evaluate(e=>getComputedStyle(e).objectFit);assert.equal(fit,'contain');
 return b;
}
function noSideEffects(s){assert.deepEqual(s.errors,[],'No runtime exceptions');assert.deepEqual(s.writes,[],'No writes');}
const cases=[];
function test(name,fn){cases.push([name,fn]);}

test('503, 429 and disconnected request recover original image (1490 desktop)',async()=>{
 const s=createScenario(['once-503','once-429','offline-once','ok']);const {ctx,page}=await context(s,1490,1100);
 try{
  await go(page,category+'?discoveryAsOf='+encodeURIComponent('2026-12-30T17:15:23.182092Z'));await grid(page,4);
  for(let i=0;i<3;i++){await frame(page,i).scrollIntoViewIfNeeded();await decoded(image(page,i),s.rows[i].url);}
  await decoded(image(page,3),s.rows[3].url);
  for(let i=0;i<3;i++){
   const h=hit(s,s.rows[i].url);assert.equal(h.length,2,'Exactly initial + one retry');assert.ok(h[1].at-h[0].at>=1500,'Wait/backoff instead of immediate repeat');assert.ok(h.every(x=>x.query===''),'No cache-busting mutation');
  }
  assert.equal(hit(s,s.rows[3].url).length,1,'No retry successful initial load');
  assert.equal(s.http.find(x=>x.path===s.rows[0].url).status,503);assert.equal(s.http.find(x=>x.path===s.rows[1].url).status,429);
  assert.equal(s.http.filter(x=>x.path===s.rows[2].url).length,1,'Browser first request failed before API');
  for(let i=0;i<4;i++)await layout(page,i);await pageWidth(page);noSideEffects(s);
  console.log('Recovery delays ms',s.rows.slice(0,3).map(r=>{const a=hit(s,r.url);return a[1].at-a[0].at;}));
 }finally{await ctx.close();}
});

test('24-card burst is staggered and each visible photo recovers once',async()=>{
 const s=createScenario(Array(24).fill('once-429'));const {ctx,page}=await context(s,1490,4000);
 try{
  await go(page);await grid(page,24);
  await expect.poll(()=>s.rows.filter(r=>hit(s,r.url).length>=1).length,{timeout:15000}).toBe(24);
  await Promise.all(s.rows.map((r,i)=>decoded(image(page,i),r.url,60000)));
  const attempts=s.rows.map(r=>hit(s,r.url));assert.ok(attempts.every(h=>h.length===2));
  assert.ok(attempts.every(h=>h[1].at-h[0].at>=1500&&h.every(x=>x.query==='')));
  const times=attempts.map(h=>h[1].at).sort((a,b)=>a-b),span=times.at(-1)-times[0];
  let burst=0;for(const t of times)burst=Math.max(burst,times.filter(x=>x>=t&&x<t+100).length);
  assert.ok(span>=750,'Retry times must be spaced (no synchronized storm): '+span);
  assert.ok(burst<=10,'No 24-image retry burst inside 100ms: '+burst);
  console.log('24 retry distribution: span='+span+'ms maximum starts/100ms='+burst);
  await pageWidth(page);noSideEffects(s);
 }finally{await ctx.close();}
});

test('True 404/403 remain fallback and attempts terminate',async()=>{
 const s=createScenario(['persistent-404','persistent-403','persistent-503','missing','signed','foreign']);const {ctx,page}=await context(s,1490,1600);
 try{
  await go(page);await grid(page,6);
  for(let i=0;i<6;i++){await frame(page,i).scrollIntoViewIfNeeded();await unavailable(image(page,i));}
  await expect.poll(()=>s.rows.slice(0,3).map(r=>hit(s,r.url).length),{timeout:55000,intervals:[500]}).toEqual([3,3,3]);
  await delay(6000);
  for(let i=0;i<3;i++){
   assert.equal(hit(s,s.rows[i].url).length,3,'Bounded initial + two or fewer retries');
   await unavailable(image(page,i));assert.match(await image(page,i).getAttribute('src'),/catalog-image-unavailable\.svg$/);
   const h=hit(s,s.rows[i].url);assert.ok(h[2].at-h[1].at>=9000,'Second backoff larger than first');assert.ok(h.every(x=>x.query===''));
  }
  assert.equal(hit(s,s.rows[3].url).length,0,'Missing source not requested');
  assert.equal(hit(s,s.rows[4].url).length,1,'Signed URL not retried');
  assert.equal(s.external.filter(x=>x.url.startsWith('https://qa-blocked.invalid/')).length,1,'External never retried');
  // The single extra attempt is event-driven only, after cooldown. Advance
  // Date.now (not timer/performance) to avoid adding a 30s sleep to CI.
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await frame(page,0).scrollIntoViewIfNeeded();
  s.media.set(s.rows[2].url,'ok');
  await page.evaluate(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+65000;});
  await delay(1500);
  assert.deepEqual(s.rows.slice(0,3).map(r=>hit(s,r.url).length),[3,3,3],'No autonomous attempt after cooldown');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  try{await decoded(image(page,2),s.rows[2].url,12000);}catch(e){console.error('return recovery diagnostic',JSON.stringify({hits:s.rows.slice(0,3).map(r=>hit(s,r.url)),status:await page.locator('img[data-catalog-media=card]').evaluateAll(els=>els.slice(0,3).map(el=>({src:el.currentSrc,rect:el.getBoundingClientRect().toJSON(),state:el.getAttribute('data-media-retry-state'),count:el.getAttribute('data-media-retry-count'),now:Date.now(),visible:document.visibilityState,online:navigator.onLine,viewport:innerHeight}))),http:s.http}));throw e;}
  await expect.poll(()=>s.rows.slice(0,3).map(r=>hit(s,r.url).length),{timeout:12000}).toEqual([4,4,4]);
  await unavailable(image(page,0));await unavailable(image(page,1));
  await page.evaluate(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+65000;});
  await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));});
  await delay(3500);
  assert.deepEqual(s.rows.slice(0,3).map(r=>hit(s,r.url).length),[4,4,4],'At most one recovery attempt on later focus/network');
  noSideEffects(s);await pageWidth(page);
 }finally{await ctx.close();}
});

test('Offline and hidden document pauses retry; online/visible recovers',async()=>{
 const s=createScenario(['offline-once','once-503']);const {ctx,page}=await context(s,1490,1100);
 try{
  await go(page);await grid(page,2);
  await unavailable(image(page,0));await unavailable(image(page,1));
  await ctx.setOffline(true);
  // Chromium headless may report all tabs as visible; set visibility for a
  // deterministic standard visibilitychange event without touching app code.
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
  const before=s.rows.map(r=>hit(s,r.url).length);await delay(5500);
  assert.deepEqual(s.rows.map(r=>hit(s,r.url).length),before,'No network requests while offline/hidden');
  await ctx.setOffline(false);await delay(4500);
  assert.deepEqual(s.rows.map(r=>hit(s,r.url).length),before,'Online alone must not retry hidden doc');
  await page.evaluate(()=>{delete document.visibilityState;delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  await decoded(image(page,0),s.rows[0].url,45000);await decoded(image(page,1),s.rows[1].url,45000);
  assert.deepEqual(s.rows.map(r=>hit(s,r.url).length),[2,2]);noSideEffects(s);
 }finally{await ctx.setOffline(false).catch(()=>{});await ctx.close();}
});

test('Offscreen card waits until visible (320px) and mobile/dark frame stays fixed',async()=>{
 const s=createScenario([...Array(11).fill('ok'),'once-503']);const {ctx,page}=await context(s,320,650,true);
 try{
  await go(page);await grid(page,12);
  const last=image(page,11),r=s.rows[11];
  await frame(page,11).scrollIntoViewIfNeeded();
  await unavailable(last);
  const oldRect=await layout(page,11);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await expect.poll(()=>last.evaluate(el=>el.getBoundingClientRect().top>innerHeight)).toBe(true);
  const old=hit(s,r.url).length;assert.equal(old,1);
  await delay(6500);assert.equal(hit(s,r.url).length,old,'Offscreen failed media should not be retried');
  await frame(page,11).scrollIntoViewIfNeeded();await decoded(last,r.url,45000);
  const next=await layout(page,11);assert.ok(Math.abs(oldRect.width-next.width)<1&&Math.abs(oldRect.height-next.height)<1);
  assert.equal(hit(s,r.url).length,2);await pageWidth(page);noSideEffects(s);await expect(page.locator('html')).toHaveClass(/dark/);
 }finally{await ctx.close();}
});

test('Pending retries are cancelled on real client navigation away',async()=>{
 const s=createScenario(['persistent-503','ok']);const {ctx,page}=await context(s,1490,1000);
 try{
  await go(page);await grid(page,2);await unavailable(image(page,0));
  const path=s.rows[0].url,n=hit(s,path).length;assert.equal(n,1);
  const deals=page.locator('a[href="/deals"]:visible').first();await deals.click();
  await page.waitForURL('**/deals');await expect(page.getByTestId('catalog-product-grid')).toHaveCount(0);
  await delay(6500);assert.equal(hit(s,path).length,n,'Unmounted category may not start retry');
  noSideEffects(s);
 }finally{await ctx.close();}
});

test('PDP selected photo stays current through prior-source failure/retry (390px)',async()=>{
 const s=createScenario(['persistent-503'],'ok');const {ctx,page}=await context(s,390,840);
 try{
  const r=s.rows[0];await go(page,'/products/'+r.id+'?location='+locationId+'&variant='+r.variantId);
  const main=page.locator('img[data-catalog-media=gallery]');await unavailable(main);
  const second=page.getByRole('button',{name:/Xem ảnh 2/i});
  await second.scrollIntoViewIfNeeded();await second.click();
  const next=r.media[1].url;await decoded(main,next,20000);
  await delay(6500);await decoded(main,next,1000);
  assert.ok(await main.evaluate(el=>el.naturalWidth>0&&el.complete));
  await pageWidth(page);noSideEffects(s);
 }finally{await ctx.close();}
});

const listen=()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18981,'127.0.0.1',resolve);});
try{
 await listen();
 const baseline=process.env.COVIE_MEDIA_RECOVERY_QA_BASELINE_ROOT;
 const root=baseline||fileURLToPath(new URL('../../',import.meta.url)),bin=path.join(root,'node_modules','next','dist','bin','next');
 assert.ok(path.isAbsolute(root)&&existsSync(path.join(root,'.next','BUILD_ID')),'Production build required');
 frontend=spawn(process.execPath,[bin,'start','--hostname','127.0.0.1','--port','13901'],{cwd:root,windowsHide:true,env:{...process.env,COVIE_API_INTERNAL_URL:api},stdio:['ignore','pipe','pipe']});
 frontend.stdout.on('data',b=>logs+=b.toString());frontend.stderr.on('data',b=>logs+=b.toString());
 let ready=false;for(let t=0;t<90;t++){try{const r=await fetch(origin+'/api/v1/qa-media-recovery-fixture',{signal:AbortSignal.timeout(1000)});if(r.ok&&(await r.json()).marker===marker){ready=true;break;}}catch{}await delay(500);}
 assert.ok(ready,'Isolated backend marker unavailable; refusing test');
 browser=await chromium.launch({headless:true,executablePath});
 if(baseline){
  const s=createScenario(['once-503','ok']);const {ctx,page}=await context(s,1490,1100);
  try{await go(page);await grid(page,2);await unavailable(image(page,0));await decoded(image(page,1),s.rows[1].url);await delay(7000);assert.equal(hit(s,s.rows[0].url).length,1);await unavailable(image(page,0));noSideEffects(s);console.log('BASELINE REPRODUCED: first 503 remains permanent placeholder without retry; ordinary control decodes');}
  finally{await ctx.close();}
 }else{
 const selected=process.env.COVIE_MEDIA_RECOVERY_QA_ONLY?new Set(process.env.COVIE_MEDIA_RECOVERY_QA_ONLY.split(',').map(Number)):null;
 let n=0,passed=0;for(const [name,fn] of cases){n++;if(selected&&!selected.has(n))continue;await fn();passed++;console.log('PASS '+n+' '+name);}
 console.log('PASS '+passed+' selected of '+cases.length+' catalog media recovery browser tests');
 }
}catch(e){console.error(e);console.error('Last frontend logs',logs.slice(-4000));throw e;}
finally{await browser?.close();frontend?.kill();await new Promise(resolve=>server.close(()=>resolve()));}
