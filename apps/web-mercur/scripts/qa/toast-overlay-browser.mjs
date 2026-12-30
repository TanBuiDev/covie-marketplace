#!/usr/bin/env node
/**
 * Browser regression on actual Mercur storefront / cart drawer / checkout,
 * seller ads and Admin categories. Isolated backend + synthetic cart, no real
 * credentials, orders, ads, categories or payments. No external traffic.
 * Build using COVIE_API_INTERNAL_URL=http://127.0.0.1:18981 then run this file.
 */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const api='http://127.0.0.1:18981',origin='http://127.0.0.1:13901',marker='toast-overlay-qa-v1';
const tests=new Map(),delay=ms=>new Promise(r=>setTimeout(r,ms)),money=amount=>({amount,currency:'VND'});
const gate=()=>{let release;const wait=new Promise(r=>release=r);return {wait,release};};
const merchant={id:randomUUID(),name:'Cửa hàng kiểm thử',slug:'qa-merchant',status:'ACTIVE',currentUserRole:'OWNER'};
const locationId=randomUUID(),location={id:locationId,name:'Chi nhánh QA',pickupEnabled:true,sellerDeliveryEnabled:false,addressText:'Địa chỉ tổng hợp'};
const products=['Gạo kiểm thử A','Bàn phím kiểm thử B','Mật ong kiểm thử C'].map((name,i)=>{
  const id=randomUUID(),variantId=randomUUID(),locationVariantId=randomUUID(),mediaId=randomUUID(),price=money(94000+i*1000);
  const media=[{id:mediaId,url:'/api/v1/catalog/items/'+id+'/images/'+mediaId,contentType:'image/svg+xml'}];
  return {id,name,slug:id,type:'PRODUCT',listingKind:'STANDARD',merchant,priceFrom:price,primaryMedia:media[0],media,
    primaryImageUrl:media[0].url,variantId,variantName:'Kiểm thử',locationId,resolvedLocation:location,inStock:true,
    variants:[{id:variantId,name:'Kiểm thử',defaultVariant:true,optionValueIds:[],offer:{locationVariantId,price,available:true,stockQuantity:10}}]};
});
const category={id:randomUUID(),name:'Danh mục QA',slug:'qa-category',catalogType:'PRODUCT',sortOrder:0,status:'ACTIVE',attributeCount:0};
function state(mode){
  const role=mode.startsWith('admin')?'admin':mode==='seller'?'seller':mode.startsWith('guest')?'guest':'buyer';
  return {mode,role,owner:randomUUID(),cart:null,cartWrites:0,cartUpdates:0,errors:[],fav:new Set(),favoriteWrites:0,drafts:new Map(),previews:[],advertisements:[],adminWrites:0,unexpected:[],outside:[]};
}
function itemFor(product,qty){
  return {id:randomUUID(),itemName:product.name,locationVariantId:product.variants[0].offer.locationVariantId,catalogItemId:product.id,variantId:product.variantId,
    quantity:qty,available:true,availableQuantity:10,unitPrice:product.priceFrom,lineTotal:money(qty*product.priceFrom.amount)};
}
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const fail=(res,status,code,message=code)=>json(res,status,{error:{code,message}});
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,api),p=u.pathname,method=req.method;
  if(p==='/api/v1/qa-toast-fixture')return json(res,200,{marker});
  const token=req.headers.cookie?.match(/(?:^|;\s*)qa_toast_case=([0-9a-f-]+)/)?.[1],s=tests.get(token);
  try{
    if(products.some(x=>x.primaryMedia.url===p)){
      res.writeHead(200,{'Content-Type':'image/svg+xml'});
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450"><rect width="600" height="450" fill="#ddd9d3"/><circle cx="300" cy="225" r="110" fill="#047857"/></svg>');
    }
    if(p==='/api/v1/catalog/items')return json(res,200,{page:{items:products,pageNumber:1,pageSize:24,totalItems:products.length,totalPages:1,hasMore:false,
      discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null}});
    if(/^\/api\/v1\/catalog\/items\/[^/]+$/.test(p)&&!p.endsWith('/ratings')){
      const product=products.find(x=>p.endsWith('/'+x.id));return product?json(res,200,product):fail(res,404,'NOT_FOUND');
    }
    if(p===('/api/v1/catalog/merchants/'+merchant.id))return json(res,200,{...merchant,description:'Cửa hàng QA tổng hợp',locations:[location],contacts:[]});
    if(p===('/api/v1/catalog/merchants/'+merchant.id+'/items'))return json(res,200,{page:{items:products,pageNumber:1,pageSize:24,totalItems:products.length,totalPages:1,hasMore:false}});
    if(p===('/api/v1/catalog/merchants/'+merchant.id+'/showcase'))return json(res,200,null);
    if(p.endsWith('/ratings'))return json(res,200,{});
    if(p.endsWith('/reviews'))return json(res,200,{items:[],rating:{reviewCount:0,averageRating:0}});
    if(p.includes('/deals'))return json(res,200,{enabled:false,offers:[]});
    if(p==='/api/v1/auth/csrf')return json(res,200,{token:'qa-csrf'});
    if(!s){if(method==='GET')return json(res,200,[]);return fail(res,401,'AUTH_REQUIRED');}
    if(p==='/api/v1/me')return s.role==='guest'?fail(res,401,'AUTH_REQUIRED'):json(res,200,{id:s.owner,email:'qa@invalid.test',displayName:'QA Test Account',
      globalRoles:s.role==='admin'?['ADMIN']:['USER'],accountStatus:'ACTIVE',version:1});
    if(p==='/api/v1/me/merchants')return json(res,200,s.role==='seller'?[merchant]:[]);
    if(p==='/api/v1/admin/access/me')return json(res,200,{userId:s.owner,globalRoles:['ADMIN'],adminGroups:['SYSTEM_ADMIN'],systemAdmin:true});
    if(p==='/api/v1/me/carts')return json(res,200,s.cart?[s.cart]:[]);
    if(p==='/api/v1/me/addresses')return json(res,200,s.mode==='address'?[{id:s.owner,label:'Nhà riêng',recipientName:'QA',phone:'0900000000',addressText:'Địa chỉ QA',latitude:10.77,longitude:106.69,pinSource:'USER_ADJUSTED',defaultAddress:true,version:1}]:[]);
    if(p==='/api/v1/auth/refresh')return fail(res,401,'AUTH_REQUIRED');
    if(method!=='GET'&&req.headers['x-csrf-token']!=='qa-csrf')return fail(res,403,'CSRF_INVALID');
    let raw='';for await(const part of req)raw+=part;const body=raw?JSON.parse(raw):null;
    if(p==='/api/v1/me/favorites/items/status')return json(res,200,{favoritedItemIds:[...s.fav]});
    if(p.startsWith('/api/v1/me/favorites/items/')){
      const id=p.split('/').at(-1);s.favoriteWrites++;
      if(method==='PUT'){s.fav.add(id);return json(res,200,{});}
      if(method==='DELETE'){s.fav.delete(id);return json(res,200,{});}
    }
    if(p==='/api/v1/me/carts/items'&&method==='POST'){
      s.cartWrites++;
      if(s.addGate)await s.addGate.wait;
      if(s.role==='guest')return fail(res,401,'AUTH_REQUIRED');
      if(s.mode==='errors'){
        const product=products.find(x=>x.variants[0].offer.locationVariantId===body.locationVariantId);
        const msg=product===products[1]?'QA lỗi B: Không thể xác minh tồn kho':product===products[2]?'QA lỗi C: Máy chủ cần kiểm tra lại':'QA lỗi A: Mặt hàng cần kiểm tra lại';
        s.errors.push(msg);return fail(res,422,'QA_PRODUCT_REJECTED',msg);
      }
      const product=products.find(x=>x.variants[0].offer.locationVariantId===body.locationVariantId);assert.ok(product);
      if(!s.cart)s.cart={id:randomUUID(),version:1,merchantId:merchant.id,merchantName:merchant.name,merchantLocationId:locationId,locationName:location.name,
        pickupEnabled:true,sellerDeliveryEnabled:s.mode==='address',cartType:'PRODUCT',items:[],subtotal:money(0)};
      s.cart.items.push(itemFor(product,body.quantity));s.cart.subtotal=money(s.cart.items.reduce((sum,i)=>sum+i.lineTotal.amount,0));s.cart.version++;
      return json(res,200,s.cart);
    }
    if(/^\/api\/v1\/me\/carts\/[^/]+\/items\/[^/]+$/.test(p)&&method==='PATCH'){
      assert.ok(s.cart);s.cartUpdates++;
      if(s.mode==='address')return fail(res,422,'QA_CART_UPDATE','QA lỗi cập nhật giỏ hàng. Vui lòng thử lại.');
      const item=s.cart.items.find(i=>p.endsWith('/'+i.id));assert.ok(item);
      item.quantity=body.quantity;item.lineTotal=money(item.unitPrice.amount*body.quantity);
      s.cart.version++;s.cart.subtotal=money(s.cart.items.reduce((sum,i)=>sum+i.lineTotal.amount,0));return json(res,200,s.cart);
    }
    if(p.startsWith('/api/v1/me/checkout-drafts/')){
      const id=p.split('/').at(-1);assert.equal(req.headers['x-checkout-draft-owner'],s.owner);
      if(method==='GET')return json(res,200,s.drafts.get(id)||{revision:null,draft:null});
      if(method==='PUT'){
        const previous=s.drafts.get(id);
        if((previous?.revision??null)!==(body.revision??null))return fail(res,409,'CONFLICT');
        const snapshot={revision:randomUUID(),draft:body.draft};s.drafts.set(id,snapshot);return json(res,200,snapshot);
      }
      if(method==='DELETE'){s.drafts.delete(id);return json(res,200,{});}
    }
    if(p==='/api/v1/checkouts/preview'&&method==='POST'){
      s.previews.push(body);assert.ok(s.cart&&body.source.cartId===s.cart.id);
      const fee=body.fulfillmentMethod==='SELLER_DELIVERY'?25000:0;
      return json(res,200,{checkoutToken:randomUUID(),expiresAt:new Date(Date.now()+300000).toISOString(),fulfillmentMethod:body.fulfillmentMethod,currency:'VND',
        subtotal:s.cart.subtotal.amount,shippingFee:fee,total:s.cart.subtotal.amount+fee,knownTotal:s.cart.subtotal.amount+fee,
        items:s.cart.items.map(i=>({locationVariantId:i.locationVariantId,quantity:i.quantity,unitPrice:i.unitPrice.amount,lineTotal:i.lineTotal.amount}))});
    }
    if(p==='/api/v1/admin/categories'&&method==='GET')return json(res,200,[category]);
    if(p==='/api/v1/admin/categories'&&method==='POST'){
      s.adminWrites++;assert.equal(s.role,'admin');
      const msg=body.name==='QA thứ hai'?'QA lỗi B: Điều kiện thứ hai chưa đạt':'QA lỗi A: Danh mục phải được kiểm tra';
      return fail(res,422,'QA_ADMIN_REJECTED',msg);
    }
    if(p==='/api/v1/admin/categories/'+category.id)return json(res,200,{...category,attributes:[]});
    if(p==='/api/v1/merchants/'+merchant.id+'/ads'&&method==='POST'){
      assert.equal(s.role,'seller');
      const ad={...body,id:randomUUID(),status:'DRAFT',version:1,allowedActions:[]};s.advertisements.push(ad);return json(res,200,ad);
    }
    if(p==='/api/v1/merchants/'+merchant.id+'/ads')return json(res,200,s.advertisements);
    if(method==='GET')return json(res,200,[]);
    s.unexpected.push(method+' '+p);return fail(res,404,'QA_UNEXPECTED_WRITE');
  }catch(error){s?.unexpected.push(String(error));if(!res.headersSent)fail(res,500,'QA_FIXTURE_ERROR');}
});
const webDir=fileURLToPath(new URL('../../',import.meta.url));
const next=fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const executablePath=[process.env.COVIE_PLAYWRIGHT_CHROME,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
let browser,frontend,logs='';
const allToast=p=>p.locator('[data-sonner-toast]');
const toast=p=>p.locator('[data-sonner-toast][data-visible="true"]');
const drawer=p=>p.getByTestId('enterprise-cart-drawer');
const cards=p=>p.getByTestId('enterprise-product-card');
const add=(p,i)=>cards(p).filter({hasText:products[i].name}).getByTestId('card-add-to-cart');
const closeToast=t=>t.locator('[data-close-button]');
const host=p=>p.locator('[data-covie-toast-host]');
const one=(p,text)=>toast(p).filter({hasText:text});
async function embedded(p,dialog){await expect(host(p)).toHaveAttribute('data-toast-mode','embedded');assert.ok(await host(p).evaluate((el)=>Boolean(el.closest('[role="dialog"],dialog[open]'))),'Toast host outside modal focus scope');if(dialog)await expect(dialog.locator('[data-covie-toast-host]')).toHaveCount(1);await assertAnnounced(p);}
async function global(p){await expect(host(p)).toHaveAttribute('data-toast-mode','global');await assertAnnounced(p);}
async function assertToastContrast(t){
  const c=await t.evaluate(el=>{const css=getComputedStyle(el),canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');const rgb=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};return {fg:rgb(css.color),bg:rgb(css.backgroundColor)};});
  const L=v=>{const x=v.slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4));return .2126*x[0]+.7152*x[1]+.0722*x[2];};const a=L(c.fg),b=L(c.bg);assert.ok(c.bg[3]>240&&(Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,'Toast text contrast '+JSON.stringify(c));
}
async function keyboardTo(p,target,n=24){for(let i=0;i<n;i++){if(await target.evaluate(el=>el===document.activeElement))return;await p.keyboard.press('Tab');}assert.fail('Keyboard cannot reach '+await target.innerText());}
async function noFocusSteal(p,expected){const focus=await expected.evaluate(el=>{const a=document.activeElement;return {retained:el===a||el.contains(a),tag:a?.tagName,testId:a?.getAttribute('data-testid'),insideToast:Boolean(a?.closest('[data-covie-toast-host]'))};});assert.equal(focus.insideToast,false,'Toast stole focus: '+JSON.stringify(focus));if(!focus.retained)console.log('INFO original control changed focus during own loading/render: '+JSON.stringify(focus));}
const clickHit=async(p,locator)=>{
  await locator.scrollIntoViewIfNeeded();const b=await locator.boundingBox();assert.ok(b&&b.width>0&&b.height>0);
  const point={x:b.x+b.width/2,y:b.y+b.height/2};
  const hit=await locator.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),point);
  assert.ok(hit,'Element is obscured or cannot receive pointer: '+(await locator.innerText()));
  await p.mouse.click(point.x,point.y);
};
async function boundsClear(p,targets,{expectToast=true}={}){
  if(expectToast)await expect(toast(p).first()).toBeVisible({timeout:6000});
  // Layout may respond to opening animation; wait for final protected position,
  // then assert the toast does not visually cover *any* key action.
  let last;
  try{await expect.poll(async()=>{
    const boxes=await toast(p).evaluateAll(nodes=>nodes.filter(n=>getComputedStyle(n).visibility==='visible'&&+getComputedStyle(n).opacity>0.1).map(n=>{
      const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}));
    const windowSize=await p.evaluate(()=>({w:innerWidth,h:innerHeight}));
    last={boxes,windowSize,reason:'unknown'};
    if(expectToast&&!boxes.length){last.reason='toast not painted';return false;}
    if(boxes.some(r=>r.width<=0||r.height<=0||r.x< -1||r.y< -1||r.x+r.width>windowSize.w+1||r.y+r.height>windowSize.h+1)){last.reason='toast outside viewport';return false;}
    for(const t of targets){
      if(!await t.isVisible())continue;
      const b=await t.boundingBox();if(!b){last.reason='target missing';return false;}
      if(b.y+b.height<=0||b.y>=windowSize.h)continue;
      for(const r of boxes){
        const overlap=Math.min(b.x+b.width,r.x+r.width)-Math.max(b.x,r.x)>1&&Math.min(b.y+b.height,r.y+r.height)-Math.max(b.y,r.y)>1;
        if(overlap){last.reason='visual overlap';last.target=b;return false;}
      }
      const point={x:b.x+b.width/2,y:b.y+b.height/2};
      const hit=await t.evaluate((el,{x,y})=>{const h=document.elementFromPoint(x,y);return {ok:el.contains(h),tag:h?.tagName,testid:h?.getAttribute('data-testid'),title:h?.getAttribute('aria-label'),cls:h?.className?.toString().slice(0,150)};},point);
      if(point.y>=0&&point.y<=windowSize.h&&!hit.ok){last.reason='pointer hit';last.target=b;last.hit=hit;return false;}
    }
    return true;
  },{timeout:1200,intervals:[40,80,120,200]}).toBe(true);}catch(e){console.error('QA bounds diagnostic '+JSON.stringify(last));throw e;}
  // Recheck toast after geometry so a disappearing notification cannot create a false pass.
  if(expectToast)await expect(toast(p).first()).toBeVisible();
}
async function assertAnnounced(p){
  assert.ok(await toast(p).evaluateAll(nodes=>nodes.length>0&&nodes.every(el=>!el.closest('[aria-hidden="true"],[inert]'))),'Active toast hidden/inert in accessibility tree');
  const live=p.locator('[aria-live="polite"],[aria-live="assertive"]').filter({has:p.locator('[data-sonner-toaster]')});
  if(await live.count())assert.ok(await live.first().evaluate(el=>!el.closest('[aria-hidden="true"],[inert]')),'Live announcement hidden from assistive tech');
  else {
    const t=toast(p).first();
    assert.ok(await t.evaluate(el=>{const live=el.closest('[aria-live]')||el.querySelector('[aria-live]');return live&&!live.closest('[aria-hidden="true"],[inert]');}),'Visible toast lacks accessible live region');
  }
}
async function run(mode,width,{height=900,dark=false,reduced=false}={},body){
  if(process.env.COVIE_TOAST_QA_ONLY&&!process.env.COVIE_TOAST_QA_ONLY.split(',').includes(mode))return;
  const s=state(mode),token=randomUUID();tests.set(token,s);
  const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',colorScheme:dark?'dark':'light',reducedMotion:reduced?'reduce':'no-preference'});
  try{
    await ctx.addCookies([{name:'qa_toast_case',value:token,url:origin}]);
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();s.outside.push(u.origin);return r.abort();});
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(dark=>{
      for(const key of ['covie_theme','covie_admin_theme','covie_seller_theme'])localStorage.setItem(key,dark?'dark':'light');
      // Never write the real device clipboard; only verify the requested synthetic action.
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__qaClipboard=value;}}});
      window.__qaToastStats={maxActive:0,cartOverlapFrames:0};
      const sample=()=>{
        const items=[...document.querySelectorAll('[data-sonner-toast][data-visible="true"]:not([data-removed="true"])')].filter(n=>+getComputedStyle(n).opacity>0.2&&n.getClientRects().length);
        window.__qaToastStats.maxActive=Math.max(window.__qaToastStats.maxActive,items.length);
        const action=document.querySelector('[data-testid="enterprise-cart-drawer"] a[href^="/checkout"]');
        if(action){const a=action.getBoundingClientRect();if(a.width>0&&a.height>0&&a.left>=0&&a.right<=innerWidth&&a.top>=0&&a.bottom<=innerHeight){
          if(items.some(n=>{const b=n.getBoundingClientRect();return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;}))window.__qaToastStats.cartOverlapFrames++;
        }}requestAnimationFrame(sample);
      };requestAnimationFrame(sample);
    },dark);
    await body({p,s});
    const stats=await p.evaluate(()=>window.__qaToastStats);assert.ok(stats.maxActive<=2,'Visible toast burst exceeded 2: '+JSON.stringify(stats));
    if(mode==='cart'||mode==='address')assert.equal(stats.cartOverlapFrames,0,'Toast overlapped real cart CTA, including during animation');
    assert.deepEqual(s.unexpected,[],'Unexpected writes incl orders/payment');
    assert.deepEqual(errors,[],'Browser runtime errors');
    console.log('PASS '+mode+' '+width+'x'+height+' '+(dark?'dark':'light')+(reduced?' reduced':'')+' cartWrites='+s.cartWrites+' adminWrites='+s.adminWrites);
  }finally{s.addGate?.release();await ctx.close();tests.delete(token);}
}
async function catalog(p){
  await p.goto(origin+'/categories',{waitUntil:'domcontentloaded'});await expect(cards(p)).toHaveCount(3,{timeout:30000});
}
try{
  assert.ok(existsSync(new URL('../../.next/BUILD_ID',import.meta.url)),'Build with synthetic backend before QA');
  for(const u of [api,origin]){let occupied=false;try{await fetch(u+'/api/v1/qa-toast-fixture',{signal:AbortSignal.timeout(1200)});occupied=true;}catch{}assert.equal(occupied,false,'Test port already in use: '+u);}
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18981,'127.0.0.1',resolve);});
  frontend=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port','13901'],{cwd:webDir,env:{...process.env,COVIE_API_INTERNAL_URL:api,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  frontend.stdout.on('data',d=>logs+=d);frontend.stderr.on('data',d=>logs+=d);
  let ready=false;for(let i=0;i<60;i++){if(frontend.exitCode!==null)throw Error('Frontend exited '+logs);try{const r=await fetch(origin+'/api/v1/qa-toast-fixture',{signal:AbortSignal.timeout(1000)});assert.deepEqual(await r.json(),{marker});ready=true;break;}catch{await delay(500);}}
  assert.ok(ready,'Must proxy to exact fixture '+logs);
  browser=await chromium.launch({headless:true,executablePath});

  for(const v of [{width:1490,height:900},{width:1024,height:768,dark:true},{width:768,height:768,reduced:true},{width:390,height:844,dark:true},{width:320,height:640,reduced:true}]){
    await run('cart',v.width,v,async({p,s})=>{
      await catalog(p);await add(p,0).focus();await add(p,0).press('Enter');
      await expect(drawer(p)).toBeVisible({timeout:30000});await expect(one(p,'Đã thêm “'+products[0].name+'” vào giỏ hàng')).toBeVisible();
      const cta=drawer(p).getByRole('link',{name:'Mua hàng (1)'}),close=drawer(p).getByTestId('enterprise-cart-drawer-close');
      await expect(cta).toBeVisible();await cta.scrollIntoViewIfNeeded();await embedded(p,drawer(p));
      await assertToastContrast(one(p,products[0].name));
      if(v.reduced)assert.ok(await one(p,products[0].name).evaluate(el=>matchMedia('(prefers-reduced-motion: reduce)').matches&&getComputedStyle(el).transitionDuration.split(',').every(x=>parseFloat(x)===0)),'Reduced motion should remove toast transition');
      // The normal dialog opens and focuses its close control; it must not move focus into a passive notification.
      await expect(close).toBeFocused();await boundsClear(p,[cta,close,drawer(p).getByRole('link',{name:'Xem chi tiết giỏ hàng'})]);
      await expect(one(p,products[0].name)).toBeVisible();await clickHit(p,cta);
      await expect.poll(()=>new URL(p.url()).pathname,{timeout:15000}).toBe('/checkout');
      assert.equal(new URL(p.url()).searchParams.get('items'),s.cart.items[0].id);
      await expect(p.getByTestId('checkout-commit-btn')).toBeEnabled({timeout:20000});
      assert.equal(s.cartWrites,1);
    });
  }
  await run('errors',390,{height:844,reduced:true},async({p,s})=>{
    await catalog(p);
    await add(p,0).click();await expect(one(p,'QA lỗi A')).toBeVisible();await global(p);await noFocusSteal(p,add(p,0));
    await add(p,0).click();await expect.poll(()=>s.errors.length).toBe(2);await expect(one(p,'QA lỗi A')).toHaveCount(1);
    await add(p,1).click();await expect(one(p,'QA lỗi B')).toBeVisible();
    await add(p,2).click();await expect.poll(()=>s.errors.length).toBe(4);
    assert.ok((await toast(p).count())<=2,'Too many simultaneously visible toasts');
    await boundsClear(p,[add(p,1),add(p,2)]);await expect(one(p,'QA lỗi A')).toBeVisible();
    // Errors outlive 2.5s success and remain dismissible, distinct errors queued.
    await delay(2900);await expect(one(p,'QA lỗi A')).toBeVisible();await expect(one(p,'QA lỗi B')).toBeVisible();
    const dismissA=closeToast(one(p,'QA lỗi A'));await expect(dismissA).toBeVisible();await clickHit(p,dismissA);
    await expect(one(p,'QA lỗi C')).toBeVisible({timeout:6000});await expect(one(p,'QA lỗi B')).toBeVisible();
    assert.ok((await toast(p).count())<=2);
    await p.mouse.move(5,5);
    // Already-visible pair must move into the drawer intact; a new embedded toast starts one at a time.
    await p.getByRole('button',{name:/Mở giỏ hàng/}).click();await expect(drawer(p)).toBeVisible();await embedded(p,drawer(p));
    await expect(one(p,'QA lỗi B')).toBeVisible();await expect(one(p,'QA lỗi C')).toBeVisible();
    const close=drawer(p).getByTestId('enterprise-cart-drawer-close'),next=drawer(p).getByRole('link',{name:'Tiếp tục mua sắm'});
    await boundsClear(p,[close,next]);await clickHit(p,close);
    await expect(drawer(p)).toHaveCount(0);assert.equal(s.cartWrites,4);
  });
  await run('guest',1490,{dark:true},async({p,s})=>{
    await catalog(p);const favorite=cards(p).first().getByTestId('product-favorite-btn');
    await favorite.click();const info=one(p,'Vui lòng đăng nhập để lưu sản phẩm yêu thích');await expect(info).toBeVisible();await global(p);
    const action=info.getByRole('button',{name:'Đăng nhập'});
    await expect(action).toBeVisible();await boundsClear(p,[favorite]);
    assert.equal(await action.evaluate(el=>getComputedStyle(el).pointerEvents),'auto');
    await noFocusSteal(p,favorite);
    // Action information persists longer than passive success and can be reached by keyboard.
    await delay(3000);await expect(info).toBeVisible();
    await p.keyboard.press('Alt+t');await keyboardTo(p,action,8);await action.press('Enter');
    await expect.poll(()=>new URL(p.url()).pathname,{timeout:15000}).toBe('/login');assert.equal(s.favoriteWrites,0);
  });
  await run('guest-overlay',320,{height:640,reduced:true},async({p,s})=>{
    await catalog(p);s.addGate=gate();await add(p,0).click();await expect.poll(()=>s.cartWrites).toBe(1);
    await p.getByRole('button',{name:/Mở giỏ hàng/}).click();await expect(drawer(p)).toBeVisible();
    const close=drawer(p).getByTestId('enterprise-cart-drawer-close');await expect(close).toBeFocused();
    s.addGate.release();const info=one(p,'Vui lòng đăng nhập để thêm vào giỏ hàng CoVie.');await expect(info).toBeVisible({timeout:10000});
    await embedded(p,drawer(p));await boundsClear(p,[close]);await noFocusSteal(p,close);
    const action=info.getByRole('button',{name:'Đăng nhập'});await keyboardTo(p,action,16);await action.press('Enter');
    await expect.poll(()=>new URL(p.url()).pathname,{timeout:15000}).toBe('/login');
    await expect(drawer(p)).toHaveCount(0);await expect(p.getByRole('textbox',{name:/Email/i}).first()).toBeVisible();
    assert.equal(s.cart,null);
  });
  await run('address',390,{height:844,dark:true},async({p,s})=>{
    await catalog(p);await add(p,0).click();await expect(drawer(p)).toBeVisible();await expect(one(p,'Đã thêm')).toBeVisible();
    const inc=drawer(p).getByRole('button',{name:/Tăng số lượng/});
    await inc.click();const error=one(p,'QA lỗi cập nhật giỏ hàng');await expect(error).toBeVisible();
    const cta=drawer(p).getByRole('link',{name:'Mua hàng (1)'});
    await expect(cta).toBeVisible();await boundsClear(p,[cta]);await clickHit(p,cta);
    await expect.poll(()=>new URL(p.url()).pathname,{timeout:10000}).toBe('/checkout');
    const picker=p.getByTestId('checkout-address-picker');await expect(picker).toBeVisible({timeout:12000});
    await picker.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
    const dialog=p.getByTestId('checkout-address-dialog');await expect(dialog).toBeVisible();
    await expect(error).toBeVisible();await embedded(p,dialog);
    const close=dialog.getByTestId('checkout-address-dialog-close'),save=dialog.getByTestId('buyer-address-save-btn');
    await boundsClear(p,[close]);await expect(save).toBeDisabled();
    await clickHit(p,close);await expect(dialog).toHaveCount(0,{timeout:5000});
    assert.equal(s.cartUpdates,1);assert.equal(s.cartWrites,1);
  });
  await run('lightbox',320,{height:640,reduced:true},async({p,s})=>{
    await p.goto(origin+'/products/'+products[0].id,{waitUntil:'domcontentloaded'});const favorite=p.getByTestId('pdp-favorite-btn');
    await expect(p.getByRole('link',{name:'Tài khoản cá nhân'})).toBeVisible({timeout:30000});await expect(favorite).toBeVisible({timeout:30000});await favorite.click();await expect(one(p,'Đã thêm')).toBeVisible();
    const trigger=p.getByRole('button',{name:/Phóng to ảnh/});await trigger.click();
    const dialog=p.getByRole('dialog',{name:/Xem ảnh phóng to/});await expect(dialog).toBeVisible();
    const close=dialog.getByRole('button',{name:'Đóng xem ảnh phóng to'}),zoom=dialog.getByRole('button',{name:'Phóng to hơn'});
    await embedded(p,dialog);await expect(close).toBeFocused();await boundsClear(p,[close,zoom]);await clickHit(p,zoom);await expect(dialog.getByText('125%')).toBeVisible();
    await p.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();
    assert.equal(s.favoriteWrites,1);
  });
  await run('native',390,{height:844},async({p,s})=>{
    await p.goto(origin+'/sellers/'+merchant.id,{waitUntil:'domcontentloaded'});
    await p.getByRole('button',{name:'Mã QR',exact:true}).click();
    const dialog=p.getByRole('dialog',{name:'Mã QR cửa hàng'});
    await expect(dialog).toBeVisible({timeout:10000});
    await dialog.getByRole('button',{name:'Sao chép liên kết'}).click();
    await expect(one(p,'Đã sao chép đường dẫn.')).toBeVisible();
    await embedded(p,dialog);
    assert.equal(await p.evaluate(()=>window.__qaClipboard),origin+'/sellers/'+merchant.id);
    const close=dialog.getByRole('button',{name:'Đóng',exact:true});
    await boundsClear(p,[close,dialog.getByRole('button',{name:'Sao chép liên kết'})]);await clickHit(p,close);
    await expect(dialog).toHaveCount(0);
  });
  await run('admin-modal',1024,{height:768,dark:true},async({p,s})=>{
    await p.goto(origin+'/admin/categories',{waitUntil:'domcontentloaded'});
    const screen=p.getByTestId('admin-categories-page');await expect(screen).toBeVisible({timeout:30000});
    await screen.getByRole('button',{name:'Tạo danh mục'}).click();
    const dialog=p.getByRole('dialog',{name:'Tạo danh mục mới'});await expect(dialog).toBeVisible();
    await dialog.locator('#cat-name').fill('QA danh mục thử nghiệm');await dialog.locator('#cat-slug').fill('qa-danh-muc');
    const save=dialog.getByRole('button',{name:'Tạo danh mục'}),cancel=dialog.getByRole('button',{name:'Hủy'});
    await save.click();await expect(one(p,'QA lỗi A: Danh mục phải được kiểm tra')).toBeVisible({timeout:10000});
    await embedded(p,dialog);await boundsClear(p,[save,cancel]);await noFocusSteal(p,save);
    await save.click();await expect.poll(()=>s.adminWrites).toBe(2);await expect(one(p,'QA lỗi A')).toHaveCount(1);
    await dialog.locator('#cat-name').fill('QA thứ hai');await save.click();await expect.poll(()=>s.adminWrites).toBe(3);
    await expect(one(p,'QA lỗi A')).toBeVisible();await expect(one(p,'QA lỗi B')).toHaveCount(0);
    await clickHit(p,closeToast(one(p,'QA lỗi A')));await expect(dialog).toBeVisible();await expect(one(p,'QA lỗi B')).toBeVisible({timeout:6000});
    await boundsClear(p,[save,cancel]);await clickHit(p,cancel);await expect(dialog).toHaveCount(0);
    assert.equal(s.adminWrites,3);
  });
  await run('admin-sheet',1490,{dark:true,reduced:true},async({p,s})=>{
    await p.goto(origin+'/admin/categories',{waitUntil:'domcontentloaded'});
    const screen=p.getByTestId('admin-categories-page');await expect(screen).toBeVisible({timeout:30000});await expect(screen.getByText(category.name,{exact:true})).toBeVisible();
    await screen.getByRole('button',{name:'Làm mới'}).click();await expect(one(p,'Đã làm mới danh mục hệ thống')).toBeVisible();
    await screen.getByRole('button',{name:'Thao tác danh mục'}).click();await p.getByRole('menuitem',{name:'Xem thuộc tính'}).click();
    const dialog=p.getByRole('dialog',{name:category.name});await expect(dialog).toBeVisible();await embedded(p,dialog);
    const close=dialog.locator('[data-slot="sheet-close"]');
    if(await close.count()) {await boundsClear(p,[close]);await clickHit(p,close);}
    else await p.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);assert.equal(s.adminWrites,0);
  });
  await run('seller',768,{height:768,dark:true},async({p,s})=>{
    await p.goto(origin+'/seller/ads',{waitUntil:'domcontentloaded'});
    await p.getByTestId('seller-ads-toggle-create').click();
    const save=p.getByRole('button',{name:'Lưu bản nháp'});
    await p.locator('#ad-title').fill('  ');await save.click();await expect(one(p,'Vui lòng nhập tiêu đề chiến dịch.')).toBeVisible();
    await global(p);await boundsClear(p,[save]);await noFocusSteal(p,save);
    await p.keyboard.press('Control+k');const dialog=p.getByTestId('seller-command-dialog');await expect(dialog).toBeVisible();await embedded(p,dialog);
    const close=dialog.getByRole('button',{name:'Đóng tìm nhanh'});await boundsClear(p,[close,dialog.getByTestId('seller-command-input')]);await clickHit(p,close);await expect(dialog).toHaveCount(0);
    await p.locator('#ad-title').fill('QA chiến dịch giả lập');await save.click();
    const success=one(p,'Đã tạo chiến dịch nháp.');await expect(success).toBeVisible();
    assert.equal(s.advertisements.length,1);
    await global(p);await boundsClear(p,[p.getByTestId('seller-ads-toggle-create')]);
    await assertToastContrast(success);assert.equal(await success.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    const start=Date.now();await delay(500);await expect(success).toBeVisible();
    await expect(success).toHaveCount(0,{timeout:4000});
    assert.ok(Date.now()-start<4800,'Passive success should not last 10 seconds');
  });
  console.log('PASS actual cart drawer 5 viewports, duplicate/distinct errors, guest actions, address/lightbox/admin modal and sheet, seller form; no live writes/orders.');

}finally{await browser?.close();frontend?.kill();if(server.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}}
