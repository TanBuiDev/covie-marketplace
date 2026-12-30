#!/usr/bin/env node
/**
 * Browser QA of real storefront entry points with a synthetic loopback backend.
 * The seven audited/licensed photos are checked byte-for-byte against the existing
 * immutable production attribution manifest. No outside requests or payments.
 * Build with COVIE_API_INTERNAL_URL=http://127.0.0.1:18981, then run with
 * COVIE_PROVENANCE_QA_PHOTO_DIR=<absolute independently verified photo directory>.
 */
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync,readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const api='http://127.0.0.1:18981',origin='http://127.0.0.1:13901',marker='customer-copy-qa-v1';
const photoDir=process.env.COVIE_PROVENANCE_QA_PHOTO_DIR;
assert.ok(photoDir&&path.isAbsolute(photoDir),'Set COVIE_PROVENANCE_QA_PHOTO_DIR');
const registryBytes=readFileSync(new URL('../../src/lib/covie/catalog-illustration-provenance.json',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(registryBytes.toString('utf8').replace(/\r\n/g,'\n')),'10e47b419cdbcf9eccc5f533a5fc2ec0359bb55c83cebbc0ada505a52681b7f0','Exact seven-photo attribution manifest must not change');
const registry=JSON.parse(registryBytes);
const audit=JSON.parse(readFileSync(path.join(photoDir,'reviewed-real-photo-upload-manifest.json')));
assert.equal(audit.entries.length,7);assert.equal(Object.keys(registry).length,7);
const names={661:'Rau củ theo mùa',662:'Sửa khóa tận nơi',663:'Kệ gỗ thanh lý',664:'Trái cây địa phương',665:'Gạo hữu cơ',666:'Vệ sinh nhà cửa',667:'Mật ong địa phương'};
const merchant={id:randomUUID(),name:'Cửa hàng kiểm thử',slug:'qa-shop',status:'ACTIVE'};
const locationId=randomUUID(),loc={id:locationId,name:'Chi nhánh kiểm thử',addressText:'Địa chỉ tổng hợp',pickupEnabled:true,sellerDeliveryEnabled:true,serviceEnabled:true};
const money=amount=>({amount,currency:'VND'});
const targets=audit.entries.map(e=>{
  assert.ok(e.cameraPhotoVerified&&e.commercialReuseVerified);
  assert.equal(path.basename(e.file),e.file);
  const bytes=readFileSync(path.join(photoDir,e.file));
  assert.equal(sha(bytes),e.sha256);assert.equal(bytes.length,e.bytes);
  const matches=Object.entries(registry).filter(([,c])=>c.imageSha256===e.sha256);
  assert.equal(matches.length,1);
  const [mediaId,credit]=matches[0];
  assert.equal(credit.creator,e.creator);assert.equal(credit.license,e.license);assert.equal(credit.licenseUrl,e.licenseUrl);assert.equal(credit.sourceUrl,e.sourceUrl);
  return {...e,credit,bytes,mediaId,id:'66666666-6666-4666-8666-666666666'+e.suffix,name:names[e.suffix],
    type:[662,666].includes(e.suffix)?'SERVICE':'PRODUCT',listingKind:e.suffix===663?'RESALE':'STANDARD'};
});
const ordinary={...targets.find(e=>e.suffix===665),mediaId:randomUUID(),id:randomUUID(),name:'Ảnh sản phẩm thông thường',credit:null};
const allTargets=[...targets,ordinary],mediaUrl=e=>'/api/v1/catalog/items/'+e.id+'/images/'+e.mediaId;
const mediaBytes=new Map(allTargets.map(e=>[mediaUrl(e),e.bytes]));
function product(e){
  const media=[{id:e.mediaId,url:mediaUrl(e),contentType:'image/webp'}];
  // Mixed gallery asserts the disclosed provenance never travels to an ordinary photo.
  if(e.suffix===661&&e.credit){
    const id=randomUUID(),url='/api/v1/catalog/items/'+e.id+'/images/'+id;
    mediaBytes.set(url,ordinary.bytes);media.push({id,url,contentType:'image/webp'});
  }
  const priceFrom=money(94000),variantId=e.id+'-v';
  return {id:e.id,name:e.name,slug:e.id,type:e.type,listingKind:e.listingKind,merchant,priceFrom,media,primaryMedia:media[0],
    primaryImageUrl:media[0].url,variantId,variantName:'Kiểm thử',locationId,inStock:true,resolvedLocation:loc,
    variants:[{id:variantId,name:'Kiểm thử',defaultVariant:true,optionValueIds:[],offer:{locationVariantId:e.id+'-offer',available:true,price:priceFrom,stockQuantity:3}}]};
}
const products=allTargets.map(product),delay=ms=>new Promise(r=>setTimeout(r,ms));
const scenarios=new Map(),state=(mode)=>{
  const item={id:randomUUID(),locationVariantId:randomUUID(),catalogItemId:targets.find(e=>e.suffix===665).id,itemName:'Gạo hữu cơ',quantity:1,available:true,unitPrice:money(94000),lineTotal:money(94000)};
  const cart={id:randomUUID(),version:1,merchantName:merchant.name,merchantId:merchant.id,merchantLocationId:locationId,locationName:loc.name,cartType:'PRODUCT',
    sellerDeliveryEnabled:!mode.startsWith('capability-'),pickupEnabled:!['delivery-only','capability-unavailable','unknown'].includes(mode),items:[item],subtotal:money(94000)};
  return {mode,owner:randomUUID(),cart,item,drafts:new Map(),quotes:new Map(),created:new Map(),posts:[],previews:[],unexpected:[],missing:mode!=='available'};
};
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const fail=(res,status,code,message=code)=>json(res,status,{error:{code,message}});
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,api),p=u.pathname;
  if(p==='/api/v1/qa-customer-copy-fixture')return json(res,200,{marker});
  const token=req.headers.cookie?.match(/(?:^|;\s*)qa_copy_case=([0-9a-f-]+)/)?.[1],s=scenarios.get(token);
  try{
    if(mediaBytes.has(p)){res.writeHead(200,{'Content-Type':'image/webp'});return res.end(mediaBytes.get(p));}
    if(p==='/api/v1/catalog/items')return json(res,200,{page:{items:products,pageNumber:1,pageSize:24,totalItems:products.length,totalPages:1,hasMore:false,
      discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null}});
    if(/^\/api\/v1\/catalog\/items\/[^/]+$/.test(p)&&!p.endsWith('/ratings')){
      const product=products.find(x=>p.endsWith('/'+x.id));return product?json(res,200,product):fail(res,404,'RESOURCE_NOT_FOUND');
    }
    if(/^\/api\/v1\/catalog\/locations\/[^/]+\/slots$/.test(p))return json(res,200,{configured:false,minutes:60,capacity:1,slots:[]});
    if(p.endsWith('/reviews'))return json(res,200,{items:[],rating:{reviewCount:0,averageRating:0}});
    if(p.endsWith('/ratings'))return json(res,200,{});
    if(p.includes('/deals'))return json(res,200,{enabled:false,offers:[]});
    if(p==='/api/v1/me')return s?json(res,200,{id:s.owner,displayName:'Người mua kiểm thử',globalRoles:['USER'],accountStatus:'ACTIVE'}):fail(res,401,'AUTH_REQUIRED');
    if(p==='/api/v1/auth/csrf')return json(res,200,{token:'qa-csrf'});
    if(p==='/api/v1/me/carts')return json(res,200,s&&!s.created.size?[s.cart]:[]);
    if(p==='/api/v1/me/addresses')return json(res,200,s?[{id:s.owner,label:'Địa chỉ kiểm thử',recipientName:'QA',addressText:'Địa chỉ tổng hợp',latitude:10.75,longitude:106.68,pinSource:'MANUAL',defaultAddress:true,version:1}]:[]);
    if(req.method==='GET'&&!p.startsWith('/api/v1/me/checkout-drafts/')&&!p.startsWith('/api/v1/orders/')&&!p.endsWith('/batch/result'))return json(res,200,[]);
    if(!s)return fail(res,401,'AUTH_REQUIRED');
    if(req.method!=='GET'&&req.headers['x-csrf-token']!=='qa-csrf')return fail(res,403,'CSRF_INVALID');
    let raw='';for await(const chunk of req)raw+=chunk;const body=raw?JSON.parse(raw):null;
    if(p.startsWith('/api/v1/me/checkout-drafts/')){
      const id=p.split('/').at(-1);assert.equal(req.headers['x-checkout-draft-owner'],s.owner);
      if(req.method==='GET')return json(res,200,s.drafts.get(id)||{revision:null,draft:null});
      if(req.method==='PUT'){
        const current=s.drafts.get(id);
        if((current?.revision??null)!==(body.revision??null))return fail(res,409,'DRAFT_REVISION_CONFLICT');
        const snapshot={revision:randomUUID(),draft:body.draft};s.drafts.set(id,snapshot);return json(res,200,snapshot);
      }
      if(req.method==='DELETE'){s.drafts.delete(id);return json(res,200,{});}
    }
    if(p==='/api/v1/checkouts/preview'&&req.method==='POST'){
      s.previews.push(body);
      if(body.fulfillmentMethod==='SELLER_DELIVERY'&&s.missing){
        return s.mode==='unknown'?fail(res,422,'SYNTHETIC_UNKNOWN','Internal debug detail: missing database row'):fail(res,422,'CHECKOUT_LOCATION_UNAVAILABLE','Shipping policy unavailable.');
      }
      assert.ok(body.fulfillmentMethod==='SELLER_DELIVERY'||(s.cart.pickupEnabled&&body.fulfillmentMethod==='PICKUP'));
      const fee=body.fulfillmentMethod==='PICKUP'?0:25000,checkoutToken=randomUUID();
      const q={checkoutToken,expiresAt:new Date(Date.now()+300000).toISOString(),fulfillmentMethod:body.fulfillmentMethod,currency:'VND',subtotal:94000,
        shippingFee:fee,knownTotal:94000+fee,total:94000+fee,items:[{locationVariantId:s.item.locationVariantId,quantity:1,unitPrice:94000,lineTotal:94000}]};
      s.quotes.set(checkoutToken,{q,body});return json(res,200,q);
    }
    if(p==='/api/v1/checkouts/batch/commit'&&req.method==='POST'){
      s.posts.push({key:req.headers['idempotency-key'],body});
      const [{checkoutToken,cartId}]=body.groups;const q=s.quotes.get(checkoutToken);
      assert.ok(q);assert.equal(cartId,s.cart.id);assert.equal(q.body.paymentMethod,'COD');
      const key=req.headers['idempotency-key'];assert.ok(key);
      if(!s.created.has(key)){
        const id=randomUUID(),detail={id,orderCode:'QA001',status:'PENDING_CONFIRMATION',type:'PRODUCT',merchant:{name:merchant.name,merchantId:merchant.id},
          pricing:{subtotal:94000,knownTotal:q.q.total,totalAmount:q.q.total,shippingFee:q.q.shippingFee},fulfillment:{productMethod:q.body.fulfillmentMethod},paymentMethod:'COD'};
        s.created.set(key,detail);
      }
      return json(res,200,{orders:[{id:s.created.get(key).id,cartId}]});
    }
    if(p.startsWith('/api/v1/orders/')){const o=[...s.created.values()].find(o=>p.endsWith('/'+o.id));return o?json(res,200,o):fail(res,404,'ORDER_NOT_FOUND');}
    if(p.endsWith('/batch/result')){const o=s.created.get(req.headers['idempotency-key']);return o?json(res,200,{orders:[{id:o.id,cartId:s.cart.id}]}):fail(res,404,'NO_RECEIPT');}
    s.unexpected.push(req.method+' '+p);return fail(res,404,'UNEXPECTED_FIXTURE_WRITE');
  }catch(e){s?.unexpected.push(String(e));if(!res.headersSent)fail(res,500,'FIXTURE_ERROR');}
});
const webDir=fileURLToPath(new URL('../../',import.meta.url)),next=fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const executablePath=[process.env.COVIE_PLAYWRIGHT_CHROME,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
let browser,frontend,logs='';
async function context(width,height=900){
  const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  return ctx;
}
const disclosure='[data-testid="catalog-illustration-credit"]',tech=/1\.280\s*px|metadata|WebP|chỉnh sửa tạo sinh/i;
async function image(frame,e,surface){
  const img=frame.locator('img[data-catalog-media="'+surface+'"]');
  await expect(img).toHaveCount(1);
  try{await expect.poll(async()=>{try{await img.scrollIntoViewIfNeeded({timeout:1800});return await img.evaluate(el=>el.complete&&el.naturalWidth>0);}catch{return false;}},{timeout:15000}).toBe(true);}catch(err){console.error('QA image failure',e.name,surface,await frame.count(),await img.count(),await img.evaluateAll(els=>els.map(el=>({src:el.currentSrc,nw:el.naturalWidth,complete:el.complete,html:el.outerHTML.slice(0,500)}))));throw err;}
  const dims=await img.evaluate(el=>({w:el.naturalWidth,h:el.naturalHeight,fit:getComputedStyle(el).objectFit}));
  assert.deepEqual(dims,{w:e.width,h:e.height,fit:'contain'});
  if(e.credit)await expect(img).toHaveAttribute('data-media-illustration','true');
  else await expect(img).not.toHaveAttribute('data-media-illustration','true');
  const badge=img.locator('..').locator(':scope > .covie-catalog-illustration-label');
  if(e.credit){await expect(badge).toBeVisible();await expect(badge).toHaveText('Ảnh minh họa');}
  else await expect(badge).toHaveCount(0);
}
async function credit(scope,e,keyboard=true){
  const details=scope.locator(disclosure);
  await expect(details).toHaveCount(1);
  const summary=details.locator('summary');
  await expect(summary).toBeVisible();await expect(summary).toContainText('Nguồn ảnh');
  assert.equal(await details.evaluate(el=>el.open),false);
  assert.doesNotMatch(await details.innerText(),tech,'No verbose technical caption before expansion');
  const source=details.locator('a').filter({hasText:e.credit.title||'Nguồn ảnh'});
  const license=details.locator('a').filter({hasText:e.credit.license});
  await expect(source).toBeHidden();await expect(license).toBeHidden();
  if(keyboard){await summary.focus();await summary.press('Enter');}else await summary.click();
  assert.equal(await details.evaluate(el=>el.open),true);
  await expect(source).toBeVisible();await expect(source).toHaveAttribute('href',e.credit.sourceUrl);
  await expect(license).toBeVisible();await expect(license).toHaveAttribute('href',e.credit.licenseUrl);
  await expect(details).toContainText(e.credit.creator);await expect(details).toContainText('Không xác nhận');
  // CC BY/SA requires attribution and indication that the image was modified.
  const expanded=await details.innerText();assert.doesNotMatch(expanded,tech,'Verbose conversion paragraph should not be rendered even expanded for reviewed photos');
  if(e.credit.license.startsWith('CC BY')){
    assert.match(expanded,/thu nhỏ/);assert.match(expanded,/chuyển định dạng/);assert.match(expanded,/bỏ thông tin kỹ thuật/);assert.match(expanded,/cùng giấy phép/);
  }
  await license.scrollIntoViewIfNeeded();assert.ok(await license.evaluate(el=>{const b=el.getBoundingClientRect();return b.bottom>0&&b.top<innerHeight;}));
  if(keyboard){await summary.focus();await summary.press('Enter');}else await summary.click();
  await expect(source).toBeHidden();assert.doesNotMatch(await details.innerText(),tech);
}
async function assertWidth(p){assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),await p.evaluate(()=>document.documentElement.clientWidth));}
async function photoChecks(width,height=900){
  const ctx=await context(width,height);
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await expect(page.getByTestId('catalog-experience-notice')).toContainText('CoVie chưa hỗ trợ thanh toán trực tuyến. Bạn thanh toán trực tiếp với cửa hàng.');
    await expect(page.locator('#catalog-data-disclosure')).toHaveText('CoVie chưa hỗ trợ thanh toán trực tuyến. Bạn thanh toán trực tiếp với cửa hàng.');
    await page.goto(origin+'/categories',{waitUntil:'domcontentloaded'});
    const grid=page.getByTestId('catalog-product-grid');
    await expect(grid).toBeVisible({timeout:30000});
    const cards=grid.getByTestId('enterprise-product-card');
    await expect(cards).toHaveCount(8);
    for(const e of allTargets){
      const card=cards.filter({hasText:e.name});await expect(card).toHaveCount(1);
      await image(card,e,'card');
      await expect(card.locator(disclosure)).toHaveCount(0);
    }
    for(const e of allTargets){
      console.log('CHECK PDP '+width+' '+e.name+' '+e.id);
      await page.goto(origin+'/products/'+e.id,{waitUntil:'domcontentloaded'});
      const trigger=page.getByRole('button',{name:/Phóng to ảnh/});
      await expect(trigger).toBeVisible({timeout:30000});await image(trigger,e,'gallery');
      if(e.credit)await expect(page.locator(disclosure)).toHaveCount(1);
      if(e.credit)await credit(page,e);
      else await expect(page.locator(disclosure)).toHaveCount(0);
      await assertWidth(page);
      await trigger.focus();await trigger.press('Enter');
      const dialog=page.getByRole('dialog',{name:/Xem ảnh phóng to/});
      await expect(dialog).toBeVisible();await image(dialog,e,'zoom');
      if(e.credit){
        await credit(dialog,e);
        const summary=dialog.locator(disclosure+' summary'),close=dialog.getByRole('button',{name:'Đóng xem ảnh phóng to'});
        await summary.focus();await page.keyboard.press('Tab');await expect(close).toBeFocused();
        await page.keyboard.press('Shift+Tab');await expect(summary).toBeFocused();
      }else await expect(dialog.locator(disclosure)).toHaveCount(0);
      await dialog.getByRole('button',{name:'Phóng to hơn'}).click();
      await expect(dialog.getByText('125%')).toBeVisible();
      await dialog.getByRole('button',{name:'Thu nhỏ'}).click();
      await expect(dialog.getByText('100%')).toBeVisible();
      if(e.suffix===661&&e.credit){
        await dialog.locator(disclosure+' summary').click();
        await dialog.getByRole('button',{name:'Xem ảnh 2',exact:true}).click();
        await expect(dialog.locator(disclosure)).toHaveCount(0);
        await dialog.getByRole('button',{name:/Xem ảnh 1/}).click();
        assert.equal(await dialog.locator(disclosure).evaluate(el=>el.open),false);
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();await assertWidth(page);
    }
    assert.deepEqual(errors,[]);console.log('PASS '+width+'x'+height+' seven licensed photos + ordinary control cards/PDP/zoom, keyboard and exact source/license links');
  }finally{await ctx.close();}
}
async function shippingCheck(mode,width){
  const s=state(mode),token=randomUUID();scenarios.set(token,s);
  const ctx=await context(width);await ctx.addCookies([{name:'qa_copy_case',value:token,url:origin}]);
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const commitButton=page.getByTestId('checkout-commit-btn');
  try{
    await page.goto(origin+'/checkout?items='+encodeURIComponent(s.item.id),{waitUntil:'domcontentloaded'});
    if(mode==='capability-unavailable'){
      await expect(page.getByText(/Chi nhánh chưa có hình thức nhận hàng phù hợp/)).toBeVisible({timeout:30000});
      await expect(commitButton).toBeDisabled();assert.equal(s.previews.length,0);assert.equal(s.posts.length,0);console.log('PASS disabled capability, no feasible fulfillment, no quote/order');return;
    }
    await expect.poll(()=>s.previews.length,{timeout:30000}).toBeGreaterThan(0);
    if(s.missing&&!mode.startsWith('capability-')){
      const alert=page.locator('main').getByRole('alert').filter({hasText:/giao|chi phí|phí vận chuyển/i});
      await expect(alert.first()).toBeVisible({timeout:30000});
      const msg=await alert.first().innerText();assert.doesNotMatch(msg,/Shipping policy unavailable|CHECKOUT_LOCATION_UNAVAILABLE|Internal debug detail|SYNTHETIC_UNKNOWN/i);
      assert.match(msg,/giao|chi phí|phí vận chuyển/i);
      if(mode!=='unknown'){
        assert.match(msg,/chưa thiết lập chính sách giao tận nơi/);
        if(mode==='pickup-available')assert.match(msg,/chọn tự đến lấy tại cửa hàng/);
        else assert.match(msg,/liên hệ cửa hàng hoặc thử lại sau/);
      }
      await expect(commitButton).toBeDisabled();
      await expect(page.getByTestId('checkout-preview-summary')).toHaveCount(0);
      assert.equal(s.posts.length,0);assert.equal(s.created.size,0);
      if(mode==='delivery-only'||mode==='unknown'){
        await expect(page.getByRole('radio',{name:/Tự đến lấy tại cửa hàng/})).toHaveCount(0);
        console.log('PASS delivery-only missing policy: no fake fee/quote/order; actionable Vietnamese alert: '+msg);
        return;
      }
      await expect(page.getByRole('radio',{name:/Tự đến lấy tại cửa hàng/})).toBeVisible();
      await page.getByRole('radio',{name:/Tự đến lấy tại cửa hàng/}).check();
    }
    await expect(commitButton).toBeEnabled({timeout:30000});
    if(mode==='capability-pickup'){
      await expect(page.getByText('Chi nhánh hiện chỉ hỗ trợ tự đến lấy tại cửa hàng.')).toBeVisible();
      await expect(page.getByRole('radio',{name:/Cửa hàng giao tận nơi/})).toHaveCount(0);
    }
    const preview=page.getByTestId('checkout-preview-summary');await expect(preview).toBeVisible();
    const expected=mode==='available'?119000:94000;
    const vnd=n=>new RegExp(n.toLocaleString('vi-VN').replace(/\./g,'[.\\u00a0\\u202f ]'));
    await expect(preview).toContainText(vnd(expected));
    if(mode==='available')await expect(preview).toContainText(vnd(25000));
    await commitButton.evaluate(el=>{el.click();el.click();});
    await expect(page.getByRole('heading',{name:'Đặt hàng thành công!'})).toBeVisible({timeout:30000});
    assert.equal(s.created.size,1);assert.equal(s.posts.length,1);
    assert.equal([...s.created.values()][0].pricing.totalAmount,expected);
    assert.equal([...s.created.values()][0].paymentMethod,'COD');
    console.log('PASS '+mode+' shipping checkout: '+expected+' VND, one synthetic order, one POST');
  }finally{
    assert.deepEqual(errors,[]);assert.deepEqual(s.unexpected,[]);await ctx.close();scenarios.delete(token);
  }
}
try{
  assert.ok(existsSync(new URL('../../.next/BUILD_ID',import.meta.url)));
  for(const url of [origin,api]){let occupied=false;try{await fetch(url+'/api/v1/qa-customer-copy-fixture',{signal:AbortSignal.timeout(1200)});occupied=true;}catch{}assert.equal(occupied,false,'Port occupied '+url);}
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18981,'127.0.0.1',resolve);});
  frontend=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port','13901'],{cwd:webDir,env:{...process.env,COVIE_API_INTERNAL_URL:api,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  frontend.stdout.on('data',d=>logs+=d);frontend.stderr.on('data',d=>logs+=d);
  let started=false;
  for(let i=0;i<60;i++){if(frontend.exitCode!==null)throw Error('Frontend exited '+logs);try{const r=await fetch(origin+'/api/v1/qa-customer-copy-fixture',{signal:AbortSignal.timeout(1000)});assert.deepEqual(await r.json(),{marker});started=true;break;}catch{await delay(500);}}
  assert.ok(started,'Synthetic route marker required: '+logs);
  browser=await chromium.launch({headless:true,executablePath});
  await photoChecks(1490);await photoChecks(390);await photoChecks(320,640);
  await shippingCheck('delivery-only',320);await shippingCheck('pickup-available',390);await shippingCheck('available',1490);await shippingCheck('capability-pickup',390);await shippingCheck('capability-unavailable',320);await shippingCheck('unknown',390);
  console.log('PASS 3 photo viewports + 6 shipping cases; 7 exact licensed photo hashes; zero live writes');
}finally{await browser?.close();frontend?.kill();if(server.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}}
