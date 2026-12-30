#!/usr/bin/env node
/**
 * Independent browser regression for stale access-cookie poisoning.
 * Actual Next homepage/category/PDP, public image/slot requests, /api/session
 * and SSR refresh bridge. Synthetic loopback read-only API, no user credentials,
 * no live network or real cart/order/booking writes.
 * Build with COVIE_API_INTERNAL_URL=http://127.0.0.1:18981.
 * Backend filter/security semantics separately proven by HTTP integration tests
 * against real Spring/Security chains and signed disposable expired/revoked JWTs.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const origin='http://127.0.0.1:13901',api='http://127.0.0.1:18981',marker='session-image-qa-v1';
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const executablePath=[process.env.COVIE_PLAYWRIGHT_CHROME,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jkFEAAAAASUVORK5CYII=','base64');
const owner=randomUUID(),merchant={id:randomUUID(),name:'QA synthetic shop',slug:'qa-session-shop',status:'ACTIVE'};
const locationId=randomUUID(),loc={id:locationId,name:'QA branch',addressText:'Synthetic only',pickupEnabled:true,sellerDeliveryEnabled:true,serviceEnabled:true};
const taxonomy={id:randomUUID(),slug:'bach-hoa-do-gia-dung',name:'QA household category',catalogType:'BOTH',sortOrder:0,children:[]};
const money=amount=>({amount,currency:'VND'});
const rows=Array.from({length:8},(_,i)=>{
 const id=randomUUID(),mediaId=randomUUID(),url='/api/v1/catalog/items/'+id+'/images/'+mediaId;
 const media=[{id:mediaId,url,contentType:'image/png'}],priceFrom=money(94000+i),variantId=randomUUID(),offerId=randomUUID();
 return {id,name:i===0?'QA cleaning service':'QA household item '+i,slug:id,type:i===0?'SERVICE':'PRODUCT',listingKind:'STANDARD',categoryId:taxonomy.id,merchant,priceFrom,media,primaryMedia:media[0],primaryImageUrl:url,variantId,variantName:'QA option',locationId,inStock:true,resolvedLocation:loc,
 variants:[{id:variantId,name:'QA option',defaultVariant:true,optionValueIds:[],offer:{locationVariantId:offerId,available:true,price:priceFrom,stockQuantity:4}}]};
});
const mediaSet=new Set(rows.map(r=>r.primaryImageUrl));
const slotPath='/api/v1/catalog/locations/'+locationId+'/slots';
const staleMessage='Authentication session is no longer active.';
const invalid='AUTH_SESSION_INVALID';
const row=rows[0];
const activeToken='synthetic-active-cookie';
const tokens={malformed:'synthetic-malformed-cookie',expired:'synthetic-expired-cookie',revoked:'synthetic-revoked-cookie',valid:activeToken,guest:null};
let scenario;
function createScenario(mode,slotFailure=0){
 scenario={mode,token:tokens[mode],slotFailure,slotMode:'normal',meFailure:0,revoked:false,requests:[],browser:[],unexpected:[],errors:[],external:[],bridges:[],statuses:[]};return scenario;
}
function json(r,status,data){r.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});r.end(JSON.stringify(data));}
function fail(r,status=401,code=invalid,msg=staleMessage){return json(r,status,{error:{code,message:msg}});}
function at(req){return String(req.headers.cookie||'').match(/(?:^|;\s*)covie_at=([^;]+)/)?.[1]||null;}
function valid(req,s){return at(req)===activeToken&&!s.revoked;}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,api),p=u.pathname,s=scenario;
 if(p==='/api/v1/qa-session-image-fixture')return json(res,200,{marker});
 if(!s)return json(res,503,{error:{code:'NO_FIXTURE'}});
 const audit={path:p,query:u.search,method:req.method,hasAccess:!!at(req),auth:valid(req,s)?'valid':at(req)?'stale':'none',header:!!req.headers.authorization,at:Date.now()};s.requests.push(audit);
 const denied=req.headers.authorization==='Bearer synthetic-invalid-explicit-bearer';
 const protect=()=>valid(req,s)&&!denied;
 const answer=(status,data)=>{audit.status=status;return json(res,status,data);};
 const error=(status=401,code=invalid,message=staleMessage)=>{audit.status=status;return fail(res,status,code,message);};
 if(mediaSet.has(p)){
  if(denied)return error();
  audit.status=200;res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});return res.end(png);
 }
 if(p===slotPath){
  if(denied)return error();
  if(s.slotFailure)return error(s.slotFailure,s.slotFailure===401?invalid:'INTERNAL_ERROR',s.slotFailure===401?staleMessage:'Internal synthetic service stack trace.');
  if(s.slotMode==='malformed')return answer(200,{configured:false,minutes:0,capacity:0,slots:[]});
  if(s.slotMode==='full')return answer(200,{configured:true,minutes:60,capacity:1,slots:[]});
  if(s.slotMode==='unconfigured')return answer(200,{configured:false,minutes:60,capacity:1,slots:[]});
  const date=u.searchParams.get('date')||new Date().toISOString().slice(0,10);
  const start=new Date(date+'T15:00:00+07:00'),end=new Date(+start+3600000);
  return answer(200,{configured:true,minutes:60,capacity:3,slots:[{start:start.toISOString(),end:end.toISOString(),remaining:3}]});
 }
 if(p==='/api/v1/me'){
  if(s.meFailure)return error(s.meFailure,'TEMPORARY_UNAVAILABLE','Synthetic session backend unavailable.');
  return protect()?answer(200,{id:owner,userId:owner,displayName:'QA Active Buyer',globalRoles:['USER'],accountStatus:'ACTIVE'}):error();
 }
 if(p==='/api/v1/auth/csrf')return answer(200,{headerName:'X-CSRF-Token',token:'qa-csrf'});
 if(p==='/api/v1/auth/refresh'||p==='/api/v1/auth/logout'){s.unexpected.push(req.method+' '+p);return error();}
 if(p==='/api/v1/me/favorites/items/status'&&req.method==='POST'){
  if(!protect())return error();
  let body='';for await(const c of req)body+=c;
  const ids=JSON.parse(body||'{}').itemIds||[];
  return answer(200,{favoritedItemIds:ids.filter(x=>x===row.id)});
 }
 if(req.method!=='GET'){s.unexpected.push(req.method+' '+p);return error(405,'READ_ONLY_FIXTURE');}
 if(p.startsWith('/api/v1/me/')||p.startsWith('/api/v1/admin/')||p.startsWith('/api/v1/orders/')||p.startsWith('/api/v1/merchants/')){
  return protect()?answer(200,[]):error();
 }
 if(p==='/api/v1/categories/tree')return answer(200,[taxonomy]);
 if(p==='/api/v1/location-areas/browse')return answer(200,[]);
 if(p==='/api/v1/catalog/items'){
  if(denied)return error();
  const limit=Number(u.searchParams.get('limit')||24),type=u.searchParams.get('type'),list=type?rows.filter(r=>r.type===type):rows;
  return answer(200,{page:{items:list.slice(0,limit),pageNumber:1,pageSize:limit,totalItems:list.length,totalPages:Math.ceil(list.length/limit),hasMore:list.length>limit,nextCursor:null,
   discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||new Date().toISOString()):null}});
 }
 if(p.endsWith('/ratings'))return answer(200,{});
 if(p.endsWith('/reviews'))return answer(200,{items:[],rating:{reviewCount:0,averageRating:0}});
 if(p.endsWith('/suggestions'))return answer(200,[]);
 if(p.endsWith('/catalog/deals'))return answer(200,{enabled:false,offers:[]});
 if(p.endsWith('/storefront/cms'))return answer(200,{blocks:[],seo:{}});
 if(/^\/api\/v1\/catalog\/items\/[^/]+$/.test(p)){
  const r=rows.find(x=>p.endsWith('/'+x.id));return r?answer(200,r):error(404,'RESOURCE_NOT_FOUND','Not found');
 }
 return answer(200,[]);
});
let browser,frontend,logs='';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mediaRead=s=>s.requests.filter(x=>mediaSet.has(x.path));
const slotRead=s=>s.requests.filter(x=>x.path===slotPath);
function noSideEffects(s){assert.deepEqual(s.errors,[],'No page exceptions');assert.deepEqual(s.unexpected,[],'No business/auth mutations');}
async function make(s,width=1490,height=1100,hold=false){
 const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
 if(s.token)await ctx.addCookies([{name:'covie_at',value:s.token,url:origin,httpOnly:true,sameSite:'Lax'}]);
 let open,closed=false;
 const gate=new Promise(r=>{open=r});const release=()=>{if(!closed){closed=true;open()}};
 if(!hold)release();
 await ctx.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin!==origin){s.external.push(u.origin);return r.abort();}
  s.browser.push({path:u.pathname,method:req.method(),at:Date.now()});
  if(u.pathname==='/api/v1/auth/ssr-refresh'){
   s.bridges.push({query:u.search,at:Date.now()});await gate;
  }
  if(req.method()!=='GET'&&u.pathname!=='/api/v1/me/favorites/items/status')return r.abort();
  return r.continue();
 });
 const page=await ctx.newPage();page.on('pageerror',e=>s.errors.push(e.message));
 page.on('response',r=>{const u=new URL(r.url());if(u.pathname==='/api/session'||u.pathname==='/api/v1/auth/ssr-refresh')s.statuses.push({path:u.pathname,status:r.status(),at:Date.now()});});
 return {ctx,page,release};
}
const access=async(ctx)=>(await ctx.cookies(origin)).find(x=>x.name==='covie_at')?.value??null;
async function nav(page,p){await page.goto(origin+p,{waitUntil:'domcontentloaded',timeout:60000});}
async function readImage(img,url){
 await expect.poll(async()=>{try{return await img.evaluate((e,u)=>e.complete&&e.naturalWidth>0&&new URL(e.currentSrc,location.href).pathname===u&&!e.hasAttribute('data-media-unavailable'),url)}catch{return false}},
   {timeout:25000,intervals:[100,200,350,500]}).toBe(true);
}
async function home(page){
 await nav(page,'/');const cards=page.getByTestId('enterprise-product-card');
 await expect(cards).toHaveCount(8,{timeout:30000});
 for(const r of rows){
  const card=cards.filter({has:page.locator('a[href^="/products/'+r.id+'"]')}).first();
  await card.scrollIntoViewIfNeeded();await readImage(card.locator('img[data-catalog-media=card]'),r.primaryImageUrl);
 }
}
async function detail(page){
 await nav(page,'/products/'+row.id+'?location='+locationId+'&variant='+row.variantId);
 await readImage(page.locator('img[data-catalog-media=gallery]'),row.primaryImageUrl);
}
async function slots(page){
 const b=page.getByRole('button',{name:/Còn 3 chỗ/});
 await expect(b).toBeVisible({timeout:25000});
 await b.click();await expect(b).toHaveAttribute('aria-pressed','true');
 assert.doesNotMatch(await page.locator('body').innerText(),/Authentication session is no longer active|Internal synthetic service stack trace/);
}
const bridge='/api/v1/auth/ssr-refresh?client=1&passive=1';
async function directBridge(page){return page.evaluate(async url=>{const r=await fetch(url,{credentials:'include',cache:'no-store'});return {status:r.status,body:await r.text()};},bridge);}
async function protectedChecks(page){
 const result=await page.evaluate(async u=>{
  const calls=[['/api/v1/me',{}],['/api/v1/me/carts',{}],['/api/v1/admin/orders',{}],['/api/v1/merchants/'+u.merchant+'/catalog-items/'+u.item+'/images/'+u.media,{}],
   [u.image,{headers:{Authorization:'Bearer synthetic-invalid-explicit-bearer'}}],[u.slots,{headers:{Authorization:'Bearer synthetic-invalid-explicit-bearer'}}]];
  return Promise.all(calls.map(async([path,opts])=>({path,status:(await fetch(path,{...opts,credentials:'include',cache:'no-store'})).status})));
 },{merchant:merchant.id,item:row.id,media:row.media[0].id,image:row.primaryImageUrl,slots:slotPath+'?date=2026-12-31'});
 assert.ok(result.every(x=>x.status===401),JSON.stringify(result));
}
const cases=[];
function test(name,fn){cases.push([name,fn]);}
for(const [i,mode] of ['malformed','expired','revoked'].entries()){
 test(mode+' stale access cookie: public home pictures/service slots load before cleanup, protected denied',async()=>{
  const s=createScenario(mode),{ctx,page,release}=await make(s,i===0?1490:i===1?390:320,i===0?1100:850,true);
  try{
   await home(page);
   assert.equal(await access(ctx),s.token,'Stale cookie still exists, images do not depend on refresh/cleanup');
   const sent=mediaRead(s).filter(x=>x.auth==='stale'&&x.status===200);
   assert.ok(rows.every(r=>sent.some(x=>x.path===r.primaryImageUrl)),'Actual native media requests included stale access cookie and succeeded');
   assert.ok(s.bridges.length<=1,'Public images did not start refresh storm');
   const serviceCard=page.getByTestId('enterprise-product-card').filter({has:page.locator('a[href^="/products/'+row.id+'"]')}).first();
   const serviceLink=serviceCard.locator('a[href^="/products/'+row.id+'"]').first();
   await serviceLink.click();await page.waitForURL('**/products/'+row.id+'**');
   await readImage(page.locator('img[data-catalog-media=gallery]'),row.primaryImageUrl);await slots(page);
   assert.equal(await access(ctx),s.token,'Service slots load without access cleanup');
   assert.ok(slotRead(s).length>0&&slotRead(s).every(x=>!x.hasAccess&&x.status===200),'Identity-independent slots omit browser auth cookie');
   await protectedChecks(page);
   // Release the real no-refresh-cookie Next bridge only after native media + slots.
   release();
   await expect.poll(()=>access(ctx),{timeout:20000}).toBe(null);
   await expect.poll(()=>s.requests.filter(x=>x.path==='/api/v1/me'&&x.status===401).length).toBeGreaterThan(0);
   assert.ok(s.requests.filter(x=>x.path==='/api/v1/auth/refresh'||x.path==='/api/v1/auth/logout').length===0);
   await readImage(page.locator('img[data-catalog-media=gallery]'),row.primaryImageUrl);
   await expect(page.getByRole('button',{name:/Còn 3 chỗ/})).toBeVisible();
   await expect(page.locator('[aria-label="Đăng nhập"]:visible').first()).toBeVisible({timeout:15000});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));noSideEffects(s);
  }finally{release();await ctx.close();}
 });
}
test('Guest works with no access/refresh cookie, real service slot selection and no auth mutation',async()=>{
 const s=createScenario('guest'),{ctx,page,release}=await make(s,390,850);
 try{
  await detail(page);await slots(page);
  assert.equal(await access(ctx),null);
  assert.ok(slotRead(s).every(x=>!x.hasAccess&&x.status===200));
  assert.ok(!s.requests.some(x=>x.path==='/api/v1/auth/refresh'||x.path==='/api/v1/auth/logout'));
  noSideEffects(s);
 }finally{release();await ctx.close();}
});
test('Valid access without refresh retained; personalized favorite and header survive transient /me outage',async()=>{
 const s=createScenario('valid'),{ctx,page,release}=await make(s,1490,1000);
 try{
  await detail(page);await slots(page);
  await expect(page.getByText('QA Active Buyer',{exact:true}).first()).toBeVisible({timeout:25000});
  await expect(page.getByTestId('pdp-favorite-btn')).toHaveAttribute('aria-pressed','true',{timeout:15000});
  assert.equal(await access(ctx),activeToken);
  assert.ok(s.requests.some(x=>x.path==='/api/v1/me/favorites/items/status'&&x.auth==='valid'&&x.status===200));
  const ok=await directBridge(page);assert.equal(await access(ctx),activeToken,'Valid access cookie without RT must not be cleared');
  assert.ok([200].includes(ok.status),JSON.stringify(ok));
  s.meFailure=503;
  const previous=s.statuses.length;
  await page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'covie_auth_event',newValue:JSON.stringify({type:'refreshed',at:Date.now()})})));
  await expect.poll(()=>s.statuses.slice(previous).some(x=>x.path==='/api/session'&&x.status===503),{timeout:15000}).toBe(true);
  await expect(page.getByText('QA Active Buyer',{exact:true}).first()).toBeVisible();
  await expect(page.getByTestId('pdp-favorite-btn')).toHaveAttribute('aria-pressed','true');
  const unavailable=await directBridge(page);assert.equal(unavailable.status,503);assert.equal(await access(ctx),activeToken,'Never clear on temporary /me failure');
  s.meFailure=403;assert.equal((await directBridge(page)).status,503);assert.equal(await access(ctx),activeToken,'403 is not proof of invalid access');
  s.meFailure=429;assert.equal((await directBridge(page)).status,429);assert.equal(await access(ctx),activeToken,'Rate-limit preserves access');
  assert.ok(slotRead(s).every(x=>!x.hasAccess));
  await readImage(page.locator('img[data-catalog-media=gallery]'),row.primaryImageUrl);noSideEffects(s);
 }finally{release();await ctx.close();}
});
test('Actual slot failure shows localized actionable error, retry recovers; never fake availability',async()=>{
 const s=createScenario('guest',401),{ctx,page,release}=await make(s,320,700);
 try{
  await detail(page);
  const alert=page.getByRole('alert').filter({has:page.getByRole('button',{name:'Thử lại',exact:true})});
  await expect(alert).toBeVisible({timeout:25000});assert.doesNotMatch(await alert.innerText(),/Authentication session is no longer active|Internal synthetic/);
  assert.equal(await page.getByRole('button',{name:/Còn 3 chỗ/}).count(),0);
  await expect(page.getByTestId('pdp-add-to-cart')).toBeDisabled();
  assert.ok(slotRead(s).every(x=>!x.hasAccess&&x.status===401));
  const before=s.bridges.length;
  s.slotFailure=503;await alert.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect.poll(()=>slotRead(s).some(x=>x.status===503)).toBe(true);
  await expect(alert).toBeVisible();assert.doesNotMatch(await alert.innerText(),/Authentication session is no longer active|Internal synthetic service stack trace/);
  assert.equal(s.bridges.length,before,'Public slots errors must never trigger auth refresh');
  assert.equal(await page.getByRole('button',{name:/Còn 3 chỗ/}).count(),0);
  s.slotFailure=0;s.slotMode='malformed';await alert.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(alert).toBeVisible();await expect(page.getByTestId('pdp-add-to-cart')).toBeDisabled();
  const dateBtn=page.getByRole('button',{name:'Ngày mai',exact:true});
  s.slotMode='full';await dateBtn.click();await expect(page.getByText(/Không còn khung giờ/)).toBeVisible();
  await expect(page.getByTestId('pdp-add-to-cart')).toBeDisabled();
  s.slotMode='unconfigured';await page.getByRole('button',{name:'Ngày kia',exact:true}).click();
  await expect(page.getByText(/Chi nhánh chưa bắt buộc chọn giờ/)).toBeVisible();
  // Actual BE's explicitly configured=false, positive defaults is the only
  // successful response making the appointment selection optional.
  await expect(page.getByTestId('pdp-add-to-cart')).toBeEnabled();
  s.slotMode='normal';await dateBtn.click();await slots(page);
  await expect(page.getByTestId('pdp-add-to-cart')).toBeEnabled();
  noSideEffects(s);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }finally{release();await ctx.close();}
});

try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18981,'127.0.0.1',resolve)});
 const dir=fileURLToPath(new URL('../../',import.meta.url)),bin=fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
 assert.ok(existsSync(new URL('../../.next/BUILD_ID',import.meta.url)),'Production build required');
 frontend=spawn(process.execPath,[bin,'start','--hostname','127.0.0.1','--port','13901'],{cwd:dir,windowsHide:true,env:{...process.env,COVIE_API_INTERNAL_URL:api,COVIE_PUBLIC_URL:origin},stdio:['ignore','pipe','pipe']});
 frontend.stdout.on('data',b=>logs+=b.toString());frontend.stderr.on('data',b=>logs+=b.toString());
 let ready=false;for(let t=0;t<90;t++){try{const r=await fetch(origin+'/api/v1/qa-session-image-fixture',{signal:AbortSignal.timeout(1000)});if(r.ok&&(await r.json()).marker===marker){ready=true;break;}}catch{}await wait(500);}
 assert.ok(ready,'Loopback synthetic marker unavailable; abort');
 browser=await chromium.launch({headless:true,executablePath});
 const selected=process.env.COVIE_SESSION_IMAGE_QA_ONLY?new Set(process.env.COVIE_SESSION_IMAGE_QA_ONLY.split(',').map(Number)):null;
 let n=0,passed=0;for(const [name,fn] of cases){n++;if(selected&&!selected.has(n))continue;await fn();passed++;console.log('PASS '+n+' '+name);}
 console.log('PASS '+passed+' of '+cases.length+' selected session image browser tests');
}catch(e){console.error(e);console.error('Last frontend logs',logs.slice(-3000));if(scenario)console.error('Synthetic requests',JSON.stringify(scenario.requests.slice(-40)));throw e;}
finally{await browser?.close();frontend?.kill();await new Promise(resolve=>server.close(()=>resolve()));}
