#!/usr/bin/env node
/**
 * Chromium regression of the actual Mercur checkout with an isolated synthetic API.
 * Build with COVIE_API_INTERNAL_URL=http://127.0.0.1:18981; then run this script.
 * Ports must be vacant. No live requests, real users, orders, or provider/payment APIs.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const api='http://127.0.0.1:18981', origin='http://127.0.0.1:13901';
const marker='checkout-receipt-race-fixture-v1', cases=new Map();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const money=amount=>({amount,currency:'VND'});
const gate=()=>{let release;const wait=new Promise(r=>release=r);return {wait,release};};
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const fail=(res,status,code)=>json(res,status,{error:{code,message:code}});
const item=(name,price)=>({id:randomUUID(),locationVariantId:randomUUID(),catalogItemId:randomUUID(),variantId:randomUUID(),itemName:name,quantity:1,available:true,unitPrice:money(price),lineTotal:money(price)});
function cart(name,items,type='PRODUCT'){
  return {id:randomUUID(),version:1,merchantName:name,merchantId:randomUUID(),merchantLocationId:randomUUID(),locationName:name,cartType:type,
    pickupEnabled:true,sellerDeliveryEnabled:false,serviceEnabled:true,items,subtotal:money(items.reduce((n,i)=>n+i.unitPrice.amount,0))};
}
function fixture(mode='normal'){
  const first=item('Gạo kiểm thử',94000), untouched=item('Không được đặt dòng này',35000);
  const other=item('Bàn phím kiểm thử',150000), service=item('Vệ sinh kiểm thử',180000);
  const carts=mode==='service'?[cart('Dịch vụ QA',[service],'SERVICE')]:
    [cart('Cửa hàng QA A',[first,untouched]),...(mode==='multi'?[cart('Cửa hàng QA B',[other])]:[])];
  const selected=mode==='service'?[service.id]:[first.id,...(mode==='multi'?[other.id]:[])];
  const need={id:randomUUID(),responseItemId:randomUUID(),responseId:randomUUID(),merchantId:randomUUID(),locationId:randomUUID(),item:item('Sản phẩm báo giá QA',94000)};
  return {mode,owner:randomUUID(),carts,selected,need,untouched:untouched.id, drafts:new Map(),quotes:new Map(),orders:new Map(), receipts:new Map(),
    commits:[],previews:0,cartReads:0,deleteCalls:0,resultCalls:0,created:0, failures:[], committed:false};
}
function quoteBody(s,body) {
  const isNeed=body.source.type==='NEED_REQUEST';
  const c=isNeed?{merchantId:s.need.merchantId,merchantLocationId:s.need.locationId,merchantName:'Cửa hàng báo giá QA',cartType:'PRODUCT',items:[s.need.item]}:s.carts.find(c=>c.id===body.source.cartId);
  if(!c)return null;
  const items=isNeed?c.items:c.items.filter(i=>body.source.cartItemIds.includes(i.id));
  if(!items.length||(!isNeed&&items.length!==body.source.cartItemIds.length))return null;
  const amount=items.reduce((n,i)=>n+i.unitPrice.amount,0), token=randomUUID();
  const quote={checkoutToken:token,expiresAt:new Date(Date.now()+300000).toISOString(),merchantLocationId:c.merchantLocationId,
    fulfillmentMethod:body.fulfillmentMethod,currency:'VND',subtotal:amount,shippingFee:c.cartType==='SERVICE'?null:0,total:amount,knownTotal:amount,
    items:items.map(i=>({locationVariantId:i.locationVariantId,quantity:1,unitPrice:i.unitPrice.amount,lineTotal:i.unitPrice.amount}))};
  s.quotes.set(token,{c,items,quote,isNeed,body});
  return quote;
}
function commit(s,key,body,single){
  if(s.receipts.has(key))return s.receipts.get(key);
  const groups=single?[{checkoutToken:body.checkoutToken}]:body.groups;
  const selected=groups.map(g=>s.quotes.get(g.checkoutToken));
  assert.ok(selected.every(Boolean),'Must submit server-issued checkout token');
  const receipts=selected.map((x,i)=>{
    const id=randomUUID(),orderCode='QA-'+(s.created+1), status='PENDING_CONFIRMATION';
    s.created++;
    const detail={id,orderCode,status,type:x.c.cartType,merchant:{name:x.c.merchantName,merchantId:x.c.merchantId,locationId:x.c.merchantLocationId},
      pricing:{subtotal:x.quote.subtotal,knownTotal:x.quote.total,totalAmount:x.quote.total,shippingFee:x.quote.shippingFee},
      fulfillment:{productMethod:x.body.fulfillmentMethod},paymentMethod:x.body.paymentMethod};
    s.orders.set(id,detail);
    if(!single){
      const cart=s.carts.find(c=>c.id===groups[i].cartId);
      assert.ok(cart,'Purchase must match cart/branch');
      const used=new Set(x.items.map(i=>i.id));cart.items=cart.items.filter(i=>!used.has(i.id));cart.version++;
      cart.subtotal=money(cart.items.reduce((n,i)=>n+i.unitPrice.amount,0));
    }
    return {id,cartId:single?undefined:groups[i].cartId,orderCode,status};
  });
  s.carts=s.carts.filter(c=>c.items.length);
  const receipt={orders:receipts};s.receipts.set(key,receipt);s.committed=true;
  return receipt;
}
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,api),p=url.pathname;
  if(p==='/api/v1/qa-checkout-fixture')return json(res,200,{marker});
  // Public service availability has no session requirement. Match the real controller.
  if(req.method==='GET'&&/^\/api\/v1\/catalog\/locations\/[^/]+\/slots$/.test(p))return json(res,200,{configured:false,minutes:60,capacity:1,slots:[]});
  const token=req.headers.cookie?.match(/(?:^|;\s*)qa_checkout_case=([0-9a-f-]+)/)?.[1];
  const s=cases.get(token);
  if(!s)return fail(res,401,'AUTH_REQUIRED');
  try {
    if(p==='/api/v1/me')return json(res,200,{id:s.owner,displayName:'Người mua kiểm thử',email:'buyer@invalid.test',globalRoles:['USER'],accountStatus:'ACTIVE'});
    if(p==='/api/v1/auth/csrf')return json(res,200,{token:'qa-csrf'});
    if(p==='/api/v1/me/merchants')return json(res,200,[]);
    if(p==='/api/v1/me/addresses')return json(res,200,[{id:s.owner,label:'Địa chỉ kiểm thử',recipientName:'QA',addressText:'Địa chỉ tổng hợp',
      latitude:10.75,longitude:106.68,pinSource:'MANUAL',defaultAddress:true,version:1}]);
    if(p==='/api/v1/me/carts'){
      s.cartReads++;
      if(s.committed&&s.refreshGate)await s.refreshGate.wait;
      if(s.committed&&s.failRefresh)return fail(res,503,'SYNTHETIC_CART_REFRESH_FAILURE');
      return json(res,200,s.carts);
    }
    if(p==='/api/v1/me/need-requests/'+s.need.id)return json(res,200,{id:s.need.id,type:'PRODUCT',requestedQuantity:1});
    if(p==='/api/v1/me/need-requests/'+s.need.id+'/responses')return json(res,200,[{id:s.need.responseId,merchantId:s.need.merchantId,merchantName:'Cửa hàng báo giá QA',
      merchantLocationId:s.need.locationId,merchantLocationName:'Cửa hàng báo giá QA',version:1,items:[{id:s.need.responseItemId,locationVariantId:s.need.item.locationVariantId,
        catalogItemId:s.need.item.catalogItemId,catalogItemName:s.need.item.itemName,currentPrice:s.need.item.unitPrice,available:true,actionable:true}]}]);
    if(req.method!=='GET'&&req.headers['x-csrf-token']!=='qa-csrf')return fail(res,403,'CSRF_INVALID');
    let raw='';for await(const part of req)raw+=part;
    const body=raw?JSON.parse(raw):null;
    if(p.startsWith('/api/v1/me/checkout-drafts/')){
      const id=p.split('/').at(-1);assert.equal(req.headers['x-checkout-draft-owner'],s.owner);
      if(req.method==='GET')return json(res,200,s.drafts.get(id)||{revision:null,draft:null});
      if(req.method==='PUT'){
        const current=s.drafts.get(id);
        if((current?.revision??null)!==(body.revision??null))return fail(res,409,'DRAFT_REVISION_CONFLICT');
        const snapshot={revision:randomUUID(),draft:body.draft};s.drafts.set(id,snapshot);return json(res,200,snapshot);
      }
      if(req.method==='DELETE'){
        s.deleteCalls++;
        if(s.deleteGate)await s.deleteGate.wait;
        if(s.failDelete)return fail(res,503,'SYNTHETIC_DRAFT_CLEANUP_FAILURE');
        s.drafts.delete(id);return json(res,200,{});
      }
    }
    if(p==='/api/v1/checkouts/preview'&&req.method==='POST'){
      s.previews++;const q=quoteBody(s,body);return q?json(res,200,q):fail(res,409,'CHECKOUT_CHANGED');
    }
    if((p==='/api/v1/checkouts/batch/commit'||p==='/api/v1/checkouts/commit')&&req.method==='POST'){
      const key=req.headers['idempotency-key'];assert.ok(key,'Idempotency-Key required');
      s.commits.push({key,body,path:p});
      if(s.postGate)await s.postGate.wait;
      if(s.mode==='retry'&&s.commits.length===1)return fail(res,503,'SYNTHETIC_LOST_REQUEST');
      const single=p.endsWith('/checkouts/commit'), receipt=commit(s,key,body,single);
      if(s.mode==='recover'&&s.commits.length===1)return fail(res,503,'SYNTHETIC_LOST_RESPONSE');
      return json(res,200,single?{id:receipt.orders[0].id}:receipt);
    }
    if(p==='/api/v1/checkouts/batch/result'){
      s.resultCalls++;
      const receipt=s.receipts.get(req.headers['idempotency-key']);
      if(s.mode==='recover'&&s.resultCalls===1)return json(res,202,{});
      return receipt?json(res,200,receipt):fail(res,404,'NO_RECEIPT');
    }
    if(p.startsWith('/api/v1/orders/')){
      const order=s.orders.get(p.split('/').at(-1));return order?json(res,200,order):fail(res,404,'ORDER_NOT_FOUND');
    }
    // Read-only auxiliary header/catalog requests do not change synthetic state.
    if(req.method==='GET'){
      if(p.includes('deal')||p.includes('promotion'))return json(res,200,{offers:[],productCards:[]});
      if(p.includes('notification'))return json(res,200,{items:[],unreadCount:0});
      return json(res,200,[]);
    }
    s.failures.push(req.method+' '+p);return fail(res,404,'UNEXPECTED_FIXTURE_WRITE');
  }catch(error){s.failures.push(String(error));if(!res.headersSent)fail(res,500,'FIXTURE_ERROR');}
});

const webDir=fileURLToPath(new URL('../../',import.meta.url));
const next=fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
const req=createRequire(new URL('../../../web/package.json',import.meta.url));
const {chromium,expect}=req('@playwright/test');
const executablePath=[process.env.COVIE_PLAYWRIGHT_CHROME,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
const bad=/Một số sản phẩm đã không còn khả dụng trong giỏ|Chưa có sản phẩm được chọn/;
const button=p=>p.getByTestId('checkout-commit-btn');
const checkoutStatus=p=>p.getByTestId('checkout-transaction-status');
let browser,frontend,logs='';
async function run(mode,width,body){
  const s=fixture(mode), token=randomUUID();cases.set(token,s);
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:900}});
  try {
    s.observations=[];
    await context.exposeBinding('__qaRecordCheckout',(_source,value)=>{s.observations.push(value);});
    await context.addCookies([{name:'qa_checkout_case',value:token,url:origin}]);
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==origin)return route.abort();
      if(s.routeGate&&u.pathname.startsWith('/checkout/success')){
        s.successNavigationStarted=true;await s.routeGate.wait;
      }
      try{await route.continue();}catch(error){if(!String(error).includes('closed'))throw error;}
    });
    const page=await context.newPage();const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    if(mode==='service')await page.addInitScript(({owner,offer,start})=>sessionStorage.setItem('covie.service.pref.v2:'+owner+':'+offer,start),{owner:s.owner,offer:s.carts[0].items[0].locationVariantId,start:new Date(Date.now()+3600000).toISOString()});
    await page.addInitScript(()=>{
      window.__checkoutSamples=[];
      let previous='';
      const capture=()=>{
        const main=document.querySelector('main');
        const value=location.pathname+'|'+(main?.innerText??'[NO MAIN]');
        if(value!==previous){previous=value;window.__checkoutSamples.push(value);void window.__qaRecordCheckout?.(value);}
      };
      new MutationObserver(capture).observe(document,{childList:true,characterData:true,subtree:true});
      document.addEventListener('DOMContentLoaded',capture);
    });
    const url=mode==='need'?'/checkout?needRequestId='+s.need.id+'&needResponseItemId='+s.need.responseItemId:
      '/checkout?items='+encodeURIComponent((mode==='missing'?[randomUUID()]:s.selected).join(','));
    const open=async()=>page.goto(origin+url,{waitUntil:'domcontentloaded'});
    await body({page,s,url,open});
    assert.deepEqual(s.failures,[],'Only expected synthetic API writes');
    assert.deepEqual(errors,[],'No uncaught browser runtime error');
    console.log('PASS '+mode+' viewport='+width+' orders='+s.created+' attempts='+s.commits.length);
  } finally {
    for(const name of ['postGate','refreshGate','routeGate','deleteGate'])s[name]?.release();
    await context.close();cases.delete(token);
  }
}
const samples=page=>page.evaluate(()=>window.__checkoutSamples||[]);
async function assertNoFalse(page,s){
  const observed=s?.observations.slice(s.captureAfter??0)||await samples(page);
  if(s?.mode!=='resume')assert.ok(!observed.some(t=>/^\/checkout\|(?:\[NO MAIN\]|\s*)$/.test(t)),'Checkout became blank during transaction');
  assert.ok(!observed.some(t=>bad.test(t)), 'Checkout displayed a false missing-cart warning: '+observed.filter(t=>bad.test(t)).join('\n'));
}
async function ready(page,open,s){
  await open();await expect(button(page)).toBeEnabled({timeout:30000});
  await page.evaluate(()=>{window.__checkoutSamples=[];});
  s.captureAfter=s.observations.length;
}
async function success(page,s,count){
  await expect.poll(()=>s.created,{timeout:20000}).toBe(count);
  await expect(page.getByRole('heading',{name:s.mode==='service'?'Đã gửi yêu cầu hẹn lịch!':'Đặt hàng thành công!'})).toBeVisible({timeout:30000});
  const actual=new URL(page.url()),ids=[...s.orders.keys()];
  if(count===1)assert.equal(actual.pathname,'/checkout/success/'+ids[0]);
  else assert.deepEqual(actual.searchParams.get('orders').split(','),ids);
  await assertNoFalse(page,s);
}
try{
  assert.ok(existsSync(new URL('../../.next/BUILD_ID',import.meta.url)),'Build against fixture API first');
  for(const url of [origin,api]){
    let occupied=false;try{await fetch(url+'/api/v1/qa-checkout-fixture',{signal:AbortSignal.timeout(1200)});occupied=true;}catch{}
    assert.equal(occupied,false,'Test port already occupied: '+url);
  }
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18981,'127.0.0.1',resolve);});
  frontend=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port','13901'],{cwd:webDir,env:{...process.env,COVIE_API_INTERNAL_URL:api,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  frontend.stdout.on('data',d=>logs+=d);frontend.stderr.on('data',d=>logs+=d);
  let started=false;
  for(let i=0;i<60;i++){
    if(frontend.exitCode!==null)throw Error('Frontend exited: '+logs);
    try{const response=await fetch(origin+'/api/v1/qa-checkout-fixture',{signal:AbortSignal.timeout(1000)});assert.deepEqual(await response.json(),{marker});started=true;break;}catch{await delay(500);}
  }
  assert.ok(started,'Must proxy to synthetic fixture: '+logs);
  browser=await chromium.launch({headless:true,executablePath});
  await run('normal',1440,async({page,s,open})=>{
    await ready(page,open,s);
    s.postGate=gate();s.deleteGate=gate();s.refreshGate=gate();s.routeGate=gate();
    await button(page).evaluate(b=>{b.click();b.click();});
    await expect.poll(()=>s.commits.length).toBe(1);
    await expect(checkoutStatus(page)).toBeVisible();
    s.postGate.release();await expect.poll(()=>s.created).toBe(1);
    // A slow draft delete and slow cart refresh must not make obsolete selection visible.
    await delay(350);await expect(checkoutStatus(page)).toBeVisible();
    // Keep cleanup and refresh blocked past the bounded wait; navigation must still start.
    await expect.poll(()=>s.successNavigationStarted,{timeout:15000}).toBe(true);
    s.deleteGate.release();s.refreshGate.release();
    await delay(800);await expect(checkoutStatus(page)).toBeVisible();
    assert.ok(await page.locator('main#main-content').evaluate(el=>el.getBoundingClientRect().height>=innerHeight*0.60),'Progress shell must occupy the viewport; no footer-only flash');
    await assertNoFalse(page,s);s.routeGate.release();await success(page,s,1);
    assert.equal(s.commits.length,1);assert.equal(s.orders.values().next().value.pricing.totalAmount,94000);
    assert.deepEqual(s.carts.flatMap(c=>c.items.map(i=>i.id)),[s.untouched]);
  });
  await run('stalled',1440,async({page,s,open})=>{
    await ready(page,open,s);s.deleteGate=gate();s.refreshGate=gate();
    await button(page).click();
    // They remain blocked until teardown. This is proof that cleanup cannot hold the receipt page.
    await success(page,s,1);assert.equal(s.commits.length,1);
  });
  await run('multi',390,async({page,s,open})=>{
    await ready(page,open,s);assert.equal(await page.locator('[data-checkout-group]').count(),2);
    s.routeGate=gate();s.failDelete=true;s.failRefresh=true;
    await button(page).click();await expect.poll(()=>s.created).toBe(2);
    await expect.poll(()=>s.successNavigationStarted,{timeout:15000}).toBe(true);
    await expect(checkoutStatus(page)).toBeVisible();await assertNoFalse(page,s);
    s.routeGate.release();await success(page,s,2);
    assert.equal(s.commits.length,1);assert.deepEqual(s.carts.flatMap(c=>c.items.map(i=>i.id)),[s.untouched]);
  });
  await run('resume',390,async({page,s,open})=>{
    await ready(page,open,s);s.routeGate=gate();
    await button(page).click();await expect.poll(()=>s.created).toBe(1);
    await expect.poll(()=>s.successNavigationStarted,{timeout:15000}).toBe(true);
    await expect(checkoutStatus(page)).toBeVisible();
    assert.equal(new URL(page.url()).pathname,'/checkout');
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(checkoutStatus(page)).toBeVisible({timeout:30000});
    await expect(button(page)).toHaveCount(0);
    await assertNoFalse(page,s);
    s.routeGate.release();await success(page,s,1);assert.equal(s.commits.length,1);
  });
  await run('fresh',1440,async({page,s,open})=>{
    await ready(page,open,s);await button(page).click();await success(page,s,1);
    await page.goto(origin+'/cart',{waitUntil:'domcontentloaded'});
    await expect(page.locator('main').getByText('Không được đặt dòng này',{exact:true})).toBeVisible({timeout:30000});
    await page.locator('main').getByRole('link',{name:'Mua hàng (1)'}).click();
    await expect(button(page)).toBeEnabled({timeout:30000});
    assert.equal(new URL(page.url()).pathname,'/checkout');
    assert.equal(new URL(page.url()).searchParams.get('items'),s.untouched);
    await expect(page.locator('[data-cart-line="'+s.untouched+'"]')).toBeVisible();
    await expect(checkoutStatus(page)).toHaveCount(0);assert.equal(s.created,1);assert.equal(s.commits.length,1);
  });
  await run('missing',1440,async({page,s,open})=>{
    await open();await expect(page.getByRole('alert').filter({hasText:'Một số sản phẩm đã không còn khả dụng trong giỏ'})).toBeVisible({timeout:30000});
    await expect(button(page)).toHaveCount(0);assert.equal(s.commits.length,0);assert.equal(s.created,0);
  });
  await run('recover',390,async({page,s,open})=>{
    await ready(page,open,s);await button(page).click();
    await expect.poll(()=>s.resultCalls,{timeout:20000}).toBeGreaterThanOrEqual(1);
    await success(page,s,1);assert.ok(s.resultCalls>=2,'Recover through 202 then 200');assert.equal(s.commits.length,1);
  });
  await run('retry',1440,async({page,s,open})=>{
    await ready(page,open,s);await button(page).click();
    await expect.poll(()=>s.resultCalls,{timeout:20000}).toBeGreaterThanOrEqual(1);
    await page.getByRole('button',{name:/Thử lại đúng yêu cầu trước/}).click();
    await success(page,s,1);assert.equal(s.commits.length,2);assert.deepEqual(s.commits[0],s.commits[1],'Retry must reuse exact same body/key');
  });
  await run('service',390,async({page,s,open})=>{
    await ready(page,open,s);
    const prefKey='covie.service.pref.v2:'+s.owner+':'+s.carts[0].items[0].locationVariantId;
    // Only seed on initial page; SPA navigation must clear the purchased preference.
    assert.ok(await page.evaluate(key=>sessionStorage.getItem(key),prefKey));
    await button(page).click();await success(page,s,1);assert.equal(s.commits.length,1);
    assert.equal(s.orders.values().next().value.type,'SERVICE');
    assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),prefKey),null);
  });
  await run('need',1440,async({page,s,open})=>{
    await ready(page,open,s);await button(page).click();await success(page,s,1);
    assert.equal(s.commits.length,1);assert.equal(s.commits[0].path,'/api/v1/checkouts/commit');assert.match(s.commits[0].key,/^checkout-/);
  });
  console.log('PASS 10 browser scenarios with delayed post/cleanup/refresh/navigation, actual missing selection, ambiguity, replay, service and need quote.');
}finally{
  await browser?.close();frontend?.kill();
  for(const s of cases.values())for(const name of ['postGate','refreshGate','routeGate','deleteGate'])s[name]?.release();
  if(server.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
