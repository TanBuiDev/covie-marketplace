#!/usr/bin/env node
/**
 * Browser regression for the actual Mercur address book + checkout picker.
 * Build against http://127.0.0.1:18981, run this file; fixture only listens
 * on isolated loopback and browser never contacts real geocoders or tile hosts.
 * All recipient, phone, street, location and order quote data are synthetic.
 */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const api='http://127.0.0.1:18981',origin='http://127.0.0.1:13901',marker='buyer-address-qa-v1';
const scenarios=new Map(),delay=ms=>new Promise(r=>setTimeout(r,ms)),money=amount=>({amount,currency:'VND'});
const gpsPoint={latitude:10.77123,longitude:106.69123},poiPoint={latitude:10.78123,longitude:106.70123};
const lookupAddress='Số 11, Đường QA reverse, Khu vực kiểm thử';
const poiAddress='Điểm QA địa danh, Đường QA số 12';
function pngChunk(name,data){
  const b=Buffer.concat([Buffer.from(name),data]);let crc=0xffffffff;
  for(const byte of b){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const header=Buffer.alloc(4),tail=Buffer.alloc(4);header.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([header,b,tail]);
}
function makeTile(){
  const head=Buffer.alloc(13);head.writeUInt32BE(256,0);head.writeUInt32BE(256,4);head[8]=8;head[9]=2;
  const raw=Buffer.alloc((256*3+1)*256);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){const i=y*769+1+x*3;const gray=(x%64===0||y%64===0)?190:235;raw[i]=gray;raw[i+1]=gray;raw[i+2]=gray;}
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',head),pngChunk('IDAT',deflateSync(raw)),pngChunk('IEND',Buffer.alloc(0))]);
}
const syntheticTile=makeTile();
const gate=()=>{let release;const wait=new Promise(r=>release=r);return{wait,release};};
const seedAddress=(label,defaultAddress,coords)=>({id:randomUUID(),label,recipientName:'Người nhận QA',phone:'0900000000',addressText:label+' · Địa chỉ tổng hợp',
  latitude:coords.latitude,longitude:coords.longitude,pinSource:'USER_ADJUSTED',note:'Ghi chú giữ nguyên '+label,defaultAddress,version:1});
function state(mode){
  const first=seedAddress('Nhà riêng',true,gpsPoint),second=seedAddress('Kho QA',false,poiPoint);
  const item={id:randomUUID(),locationVariantId:randomUUID(),itemName:'Gạo kiểm thử',quantity:1,available:true,unitPrice:money(94000),lineTotal:money(94000)};
  const cart={id:randomUUID(),version:1,cartType:'PRODUCT',merchantId:randomUUID(),merchantLocationId:randomUUID(),merchantName:'Cửa hàng kiểm thử',
    pickupEnabled:true,sellerDeliveryEnabled:true,items:[item],subtotal:money(94000)};
  return {mode,owner:randomUUID(),addresses:[first,second],first:first.id,second:second.id,item,cart,
    providerEnabled:mode!=='disabled',requests:[],writes:[],lookupCalls:[],searchCalls:[],drafts:new Map(),previews:[],unexpected:[],blockedExternal:[],tileStubs:0};
}
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const fail=(res,status,code,message=code)=>json(res,status,{error:{code,message}});
function ownedHeader(req,s,required=false){
  const header=req.headers['x-address-owner'];
  return (!header&&!required)||header===s.owner;
}
function updateDefault(s,saved){
  if(saved.defaultAddress)for(const other of s.addresses)if(other.id!==saved.id&&other.defaultAddress){other.defaultAddress=false;other.version++;}
}
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,api),p=u.pathname;
  if(p==='/api/v1/qa-address-fixture')return json(res,200,{marker});
  const token=req.headers.cookie?.match(/(?:^|;\s*)qa_address_case=([0-9a-f-]+)/)?.[1],s=scenarios.get(token);
  if(!s)return fail(res,401,'AUTH_REQUIRED');
  try{
    const method=req.method;s.requests.push({method,path:p,query:Object.fromEntries(u.searchParams)});
    if(p==='/api/v1/me')return json(res,200,{id:s.owner,displayName:'Người nhận QA',email:'qa@invalid.test',globalRoles:['USER'],accountStatus:'ACTIVE',version:1});
    if(p==='/api/v1/auth/csrf')return json(res,200,{token:'qa-csrf'});
    if(p==='/api/v1/me/carts')return json(res,200,[s.cart]);
    if(p==='/api/v1/me/merchants')return json(res,200,[]);
    if(method!=='GET'&&req.headers['x-csrf-token']!=='qa-csrf')return fail(res,403,'CSRF_INVALID');
    let raw='';for await(const chunk of req)raw+=chunk;const body=raw?JSON.parse(raw):null;
    if(p==='/api/v1/me/addresses/geocoding/capabilities'){
      if(!ownedHeader(req,s))return fail(res,403,'ACCESS_DENIED');
      return json(res,200,{reverseAvailable:s.providerEnabled,searchAvailable:s.providerEnabled});
    }
    if(p==='/api/v1/me/addresses/geocoding/reverse'){
      if(!ownedHeader(req,s,true)||method!=='POST')return fail(res,403,'ACCESS_DENIED');
      s.lookupCalls.push({method,body,query:Object.fromEntries(u.searchParams)});
      if(s.reverseGate)await s.reverseGate.wait;
      if(!s.providerEnabled||s.mode==='lookup-fail')return fail(res,503,'ADDRESS_LOOKUP_UNAVAILABLE','Address lookup unavailable.');
      if(s.mode==='quota')return fail(res,429,'RATE_LIMIT_EXCEEDED','Quota exhausted.');
      return json(res,200,{addressText:lookupAddress,attribution:'© QA geocoder',attributionUrl:'https://example.invalid/attribution',dataAttribution:'© OpenStreetMap contributors',dataAttributionUrl:'https://www.openstreetmap.org/copyright'});
    }
    if(p==='/api/v1/me/addresses/geocoding/search'){
      if(!ownedHeader(req,s,true)||method!=='POST')return fail(res,403,'ACCESS_DENIED');
      s.searchCalls.push({method,body,query:Object.fromEntries(u.searchParams)});
      if(s.searchGate)await s.searchGate.wait;
      if(!s.providerEnabled||s.mode==='lookup-fail')return fail(res,503,'ADDRESS_LOOKUP_UNAVAILABLE','Address lookup unavailable.');
      if(s.mode==='quota')return fail(res,429,'RATE_LIMIT_EXCEEDED','Quota exhausted.');
      const result={addressText:poiAddress,latitude:poiPoint.latitude,longitude:poiPoint.longitude};
      return json(res,200,{results:s.mode==='empty'?[]:[result],attribution:'© QA geocoder',attributionUrl:'https://example.invalid/attribution',dataAttribution:'© OpenStreetMap contributors',dataAttributionUrl:'https://www.openstreetmap.org/copyright'});
    }
    if(p==='/api/v1/me/addresses'&&method==='GET'){
      if(!ownedHeader(req,s))return fail(res,403,'ACCESS_DENIED');
      return json(res,200,s.addresses);
    }
    if(p==='/api/v1/me/addresses'&&method==='POST'){
      if(!ownedHeader(req,s,true))return fail(res,403,'ACCESS_DENIED');
      s.writes.push({method,path:p,body,owner:req.headers['x-address-owner']});
      assert.ok(body.label?.trim()&&body.recipientName?.trim()&&body.phone?.trim()&&body.addressText?.trim());
      assert.ok(Number.isFinite(body.latitude)&&Number.isFinite(body.longitude));
      const saved={...body,id:randomUUID(),version:1,defaultAddress:body.defaultAddress||!s.addresses.length};
      updateDefault(s,saved);s.addresses.unshift(saved);return json(res,200,saved);
    }
    if(p.startsWith('/api/v1/me/addresses/')){
      const id=p.split('/').at(-1),saved=s.addresses.find(a=>a.id===id);
      if(!ownedHeader(req,s,true)||!saved)return fail(res,403,'ACCESS_DENIED');
      if(method==='PATCH'){
        s.writes.push({method,path:p,body,owner:req.headers['x-address-owner'],ifMatch:req.headers['if-match']});
        if(req.headers['if-match']!=='"v'+saved.version+'"')return fail(res,409,'RESOURCE_VERSION_CONFLICT');
        const replacement={...body,id,version:saved.version+1};updateDefault(s,replacement);s.addresses=s.addresses.map(a=>a.id===id?replacement:a);return json(res,200,replacement);
      }
      if(method==='DELETE'){
        s.writes.push({method,path:p,owner:req.headers['x-address-owner']});s.addresses=s.addresses.filter(a=>a.id!==id);res.writeHead(204);return res.end();
      }
      if(method==='GET')return json(res,200,saved);
    }
    if(p.startsWith('/api/v1/me/checkout-drafts/')){
      const id=p.split('/').at(-1);assert.equal(req.headers['x-checkout-draft-owner'],s.owner);
      if(method==='GET')return json(res,200,s.drafts.get(id)||{revision:null,draft:null});
      if(method==='PUT'){
        const current=s.drafts.get(id);
        if((current?.revision??null)!==(body.revision??null))return fail(res,409,'DRAFT_REVISION_CONFLICT');
        const snapshot={revision:randomUUID(),draft:body.draft};s.drafts.set(id,snapshot);return json(res,200,snapshot);
      }
      if(method==='DELETE'){s.drafts.delete(id);return json(res,200,{});}
    }
    if(p==='/api/v1/checkouts/preview'&&method==='POST'){
      s.previews.push(body);assert.equal(body.source.cartId,s.cart.id);
      const addr=s.addresses.find(a=>a.id===body.addressId);
      if(body.fulfillmentMethod==='SELLER_DELIVERY'&&!addr)return fail(res,422,'CHECKOUT_FULFILLMENT_NOT_SUPPORTED','Delivery address is unavailable.');
      const fee=body.fulfillmentMethod==='PICKUP'?0:25000;
      return json(res,200,{checkoutToken:randomUUID(),expiresAt:new Date(Date.now()+300000).toISOString(),fulfillmentMethod:body.fulfillmentMethod,currency:'VND',
        subtotal:94000,shippingFee:fee,knownTotal:94000+fee,total:94000+fee,items:[{locationVariantId:s.item.locationVariantId,quantity:1,unitPrice:94000,lineTotal:94000}]});
    }
    if(p==='/api/v1/me/need-requests/composer-capabilities')return json(res,200,{enhancedWritesEnabled:true});
    if(p.includes('/deals'))return json(res,200,{enabled:false,offers:[]});
    if(method==='GET')return json(res,200,[]);
    s.unexpected.push(method+' '+p);return fail(res,404,'QA_UNEXPECTED_WRITE');
  }catch(error){s.unexpected.push(String(error));if(!res.headersSent)fail(res,500,'QA_FIXTURE_ERROR');}
});
const webDir=fileURLToPath(new URL('../../',import.meta.url));
const next=fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
const req=createRequire(new URL('../../../web/package.json',import.meta.url));
const {chromium,expect}=req('@playwright/test');
const executablePath=[process.env.COVIE_PLAYWRIGHT_CHROME,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
let browser,frontend,logs='';
async function run(mode,width,{dark=false,gps='native',tiles='ok'}={},body){
  if(process.env.COVIE_ADDRESS_QA_ONLY&&!process.env.COVIE_ADDRESS_QA_ONLY.split(',').includes(mode))return; const s=state(mode),token=randomUUID();scenarios.set(token,s);
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:dark?'dark':'light',
    geolocation:{...gpsPoint,accuracy:25},permissions:gps==='native'?['geolocation']:[]});
  try{
    await ctx.addCookies([{name:'qa_address_case',value:token,url:origin}]);
    await ctx.route('**/*',route=>{
      const request=route.request(),u=new URL(request.url());
      // Explicitly isolate every external request. Tiles are returned locally;
      // no address, coordinates, search query or provider traffic leaves loopback.
      if(u.origin===origin)return route.continue();
      if(request.resourceType()==='image'&&/\/\d+\/\d+\/\d+\.png$/.test(u.pathname)){
        s.tileStubs++;
        return tiles==='ok'?route.fulfill({status:200,contentType:'image/png',body:syntheticTile}):route.abort();
      }
      s.blockedExternal.push(u.origin);return route.abort();
    });
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({dark,gps,point})=>{
      localStorage.setItem('covie_theme',dark?'dark':'light');
      if(gps!=='native')Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success,error){
        window.__qaGpsCalls=(window.__qaGpsCalls||0)+1;
        setTimeout(()=>{
          if(gps==='denied'||gps==='timeout'||gps==='unavailable'){error({code:gps==='denied'?1:gps==='timeout'?3:2,message:'Synthetic geolocation error'});return;}
          success({coords:{...point,accuracy:gps==='inaccurate'?1250:25},timestamp:Date.now()});
        },gps==='late'?1000:25);
      }}});
    },{dark,gps,point:gpsPoint});
    const openAccount=async()=>{await page.goto(origin+'/me/addresses',{waitUntil:'domcontentloaded'});await expect(page.getByTestId('buyer-addresses-list')).toBeVisible({timeout:30000});};
    const openCheckout=async()=>{await page.goto(origin+'/checkout?items='+encodeURIComponent(s.item.id),{waitUntil:'domcontentloaded'});await expect(page.getByTestId('checkout-address-picker')).toBeVisible({timeout:30000});};
    await body({s,page,openAccount,openCheckout});
    assert.deepEqual(s.unexpected,[],'No live or unexpected writes, especially no order POST');
    assert.ok(!s.blockedExternal.some(u=>/geoapify|nominatim|geocod/i.test(u)),'Browser attempted direct geocoding request');
    assert.deepEqual(errors,[],'No browser runtime errors');
    console.log('PASS '+mode+' '+width+' '+(dark?'dark':'light')+' writes='+s.writes.length+' search='+s.searchCalls.length+' reverse='+s.lookupCalls.length+' tileStubs='+s.tileStubs);
  }finally{
    s.reverseGate?.release();s.searchGate?.release();await ctx.close();scenarios.delete(token);
  }
}
const form=p=>p.getByTestId('buyer-address-form'),save=p=>p.getByTestId('buyer-address-save-btn');
const row=(p,id)=>p.getByTestId('buyer-address-row-'+id);
const recipient=p=>form(p).locator('#addr-recipient');
const phone=p=>form(p).locator('#addr-phone');
const textField=p=>form(p).locator('#addr-text');
const detailsField=p=>form(p).locator('#addr-details');
const note=p=>form(p).locator('#addr-note');
const confirm=p=>form(p).locator('#addr-confirm-point');
const gps=p=>form(p).getByRole('button',{name:'Dùng vị trí hiện tại'});
const search=p=>form(p).getByRole('button',{name:'Tìm trên bản đồ'});
const queryField=p=>form(p).locator('#addr-search-query');
const reverse=p=>form(p).getByRole('button',{name:'Xem địa chỉ gợi ý'});
const map=p=>form(p).getByTestId('buyer-address-map');
const suggest=p=>form(p).getByRole('button',{name:'Dùng địa chỉ gợi ý'});
const type=p=>form(p).getByRole('radio');
const manual=p=>form(p).getByText('Nhập tọa độ thủ công',{exact:true});
async function manualPoint(p,lat=gpsPoint.latitude,lng=gpsPoint.longitude){
  const l=form(p).locator('#addr-latitude'),n=form(p).locator('#addr-longitude');
  if(!(await l.isVisible()))await manual(p).click();
  await l.fill(String(lat));await n.fill(String(lng));
  await form(p).getByRole('button',{name:'Áp dụng tọa độ'}).click();
}
async function clickMap(p){const m=map(p);await expect(m).toBeVisible();await expect(form(p).getByTestId('address-pin-center')).toBeEnabled({timeout:30000});await m.scrollIntoViewIfNeeded();const b=await m.boundingBox();assert.ok(b&&b.width>120&&b.height>100);await m.click({position:{x:Math.round(b.width*.68),y:Math.round(b.height*.45)}});}
async function dragMap(p){const m=map(p);await m.scrollIntoViewIfNeeded();const pin=m.locator('.leaflet-marker-icon');await expect(pin).toBeVisible();const b=await pin.boundingBox();assert.ok(b);const x=b.x+b.width/2,y=b.y+b.height/2;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+38,y+28,{steps:8});await p.mouse.up();}
async function keyboardMap(p){const m=map(p);await m.focus();await m.press('ArrowRight');await form(p).getByTestId('address-pin-center').focus();await form(p).getByTestId('address-pin-center').press('Enter');}
async function verifyOwner(s){assert.ok(s.writes.every(w=>w.owner===s.owner));assert.ok(s.lookupCalls.every(w=>w.method==='POST'&&w.body&&Object.keys(w.query).length===0));assert.ok(s.searchCalls.every(w=>w.method==='POST'&&w.body&&Object.keys(w.query).length===0));}
async function saveOnce(p,s){const n=s.writes.length;await expect(save(p)).toBeEnabled();await save(p).evaluate(el=>{el.click();el.click();});await expect.poll(()=>s.writes.length,{timeout:20000}).toBe(n+1);await expect(form(p)).toHaveCount(0,{timeout:20000});return s.writes.at(-1);}
async function startAdd(p){await p.getByTestId('buyer-add-address-btn').click();await expect(form(p)).toBeVisible();}
async function assertWidth(p){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'Horizontal overflow');}
async function assertTheme(p,dark){
  await expect(p.locator('html')).toHaveAttribute('data-theme',dark?'dark':'light');
  const colors=await recipient(p).evaluate(el=>{const css=getComputedStyle(el),canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');const rgba=c=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3);};return {fg:rgba(css.color),bg:rgba(css.backgroundColor)};});
  const lum=c=>{const rgb=c.map(x=>x/255).map(x=>x<=0.04045?x/12.92:Math.pow((x+0.055)/1.055,2.4));return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];};
  const a=lum(colors.fg),b=lum(colors.bg);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,'Address text contrast: '+JSON.stringify(colors));
  assert.equal(b<.3,dark,'Form background matches selected theme');
}
async function fillPerson(p){await recipient(p).fill('Người nhận QA mới');await phone(p).fill('0900000001');}
async function listChanged(p,s,id){await expect(row(p,id)).toBeVisible({timeout:30000});}
async function noOrder(p,s){assert.ok(s.requests.every(r=>!r.path.endsWith('/commit')));await expect(p.getByRole('heading',{name:'Đặt hàng thành công!'})).toHaveCount(0);}

try{
  assert.ok(existsSync(new URL('../../.next/BUILD_ID',import.meta.url)),'Build against synthetic origin first');
  for(const u of [origin,api]){let occupied=false;try{await fetch(u+'/api/v1/qa-address-fixture',{signal:AbortSignal.timeout(1200)});occupied=true;}catch{}assert.equal(occupied,false,'Test port occupied: '+u);}
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18981,'127.0.0.1',resolve);});
  frontend=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port','13901'],{cwd:webDir,env:{...process.env,COVIE_API_INTERNAL_URL:api,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  frontend.stdout.on('data',d=>logs+=d);frontend.stderr.on('data',d=>logs+=d);
  let ready=false;for(let i=0;i<60;i++){if(frontend.exitCode!==null)throw Error('Frontend exited '+logs);try{const r=await fetch(origin+'/api/v1/qa-address-fixture',{signal:AbortSignal.timeout(1000)});assert.deepEqual(await r.json(),{marker});ready=true;break;}catch{await delay(500);}}
  assert.ok(ready,'Frontend must proxy exactly to synthetic fixture: '+logs);
  browser=await chromium.launch({headless:true,executablePath});

  await run('gps-crud',1490,{gps:'native'},async({s,page:p,openAccount})=>{
    await openAccount();await assertWidth(p);await startAdd(p);await fillPerson(p);await assertTheme(p,false);
    await textField(p).fill('Địa chỉ QA đang gõ');await detailsField(p).fill('Tầng 2 căn QA');await note(p).fill('Ghi chú giao QA');
    await form(p).getByText('Văn phòng',{exact:true}).click();await expect(form(p).getByRole('radio',{name:'Văn phòng'})).toBeChecked();
    await delay(800);assert.equal(s.searchCalls.length,0);assert.equal(s.lookupCalls.length,0);
    s.reverseGate=gate();await gps(p).click();await expect.poll(()=>s.lookupCalls.length,{timeout:20000}).toBe(1);
    assert.deepEqual(s.lookupCalls[0].body,{latitude:gpsPoint.latitude,longitude:gpsPoint.longitude},'Explicit GPS action requests one suggestion only');
    await textField(p).fill('Địa chỉ QA tự nhập trong lúc chờ');s.reverseGate.release();
    await delay(500);await expect(textField(p)).toHaveValue('Địa chỉ QA tự nhập trong lúc chờ');
    await expect(confirm(p)).not.toBeChecked();assert.equal(s.writes.length,0);
    // Explicit lookup and acceptance must not silently replace typed text.
    await reverse(p).click();await expect.poll(()=>s.lookupCalls.length,{timeout:20000}).toBe(2);
    await expect(suggest(p)).toBeVisible({timeout:20000});
    await expect(textField(p)).toHaveValue('Địa chỉ QA tự nhập trong lúc chờ');
    await suggest(p).click();await expect(textField(p)).toHaveValue(lookupAddress);
    await expect(confirm(p)).not.toBeChecked();
    const attribution=form(p).getByRole('link',{name:/QA geocoder/});await expect(attribution).toHaveAttribute('href','https://example.invalid/attribution');await expect(form(p).getByTestId('address-attribution').getByRole('link',{name:'© OpenStreetMap contributors'})).toHaveAttribute('href','https://www.openstreetmap.org/copyright');
    await clickMap(p);await expect(confirm(p)).not.toBeChecked();
    await confirm(p).check();
    await dragMap(p);await expect(confirm(p)).not.toBeChecked();
    await expect(form(p).getByTestId('address-attribution')).toContainText('© QA geocoder');
    await confirm(p).check();await keyboardMap(p);await expect(confirm(p)).not.toBeChecked();
    await confirm(p).check();await form(p).getByText('Đặt làm địa chỉ mặc định',{exact:true}).click();await expect(form(p).getByRole('switch',{name:'Đặt làm địa chỉ mặc định'})).toBeChecked();
    const created=await saveOnce(p,s);
    assert.equal(created.method,'POST');assert.match(created.body.addressText,/Tầng 2 căn QA/);assert.match(created.body.addressText,/QA reverse/);
    assert.equal(created.body.note,'Ghi chú giao QA');assert.equal(created.body.phone,'0900000001');assert.equal(created.body.recipientName,'Người nhận QA mới');
    assert.match(created.body.label,/Văn phòng|Công ty/);assert.equal(created.body.pinSource,'USER_ADJUSTED');
    assert.ok(Math.abs(created.body.latitude-gpsPoint.latitude)>1e-6||Math.abs(created.body.longitude-gpsPoint.longitude)>1e-6);
    assert.equal(created.body.defaultAddress,true);
    const id=s.addresses.find(a=>a.recipientName==='Người nhận QA mới').id;await listChanged(p,s,id);
    await expect(row(p,id)).toContainText('Mặc định');
    await row(p,id).getByRole('button',{name:/Sửa địa chỉ/}).click();
    await expect(form(p)).toBeVisible();await expect(textField(p)).toHaveValue(created.body.addressText);
    await note(p).fill('Ghi chú chỉnh sửa QA');
    const beforeVersion=s.addresses.find(a=>a.id===id).version;
    const edited=await saveOnce(p,s);assert.equal(edited.method,'PATCH');assert.equal(edited.ifMatch,'"v'+beforeVersion+'"');
    assert.equal(edited.body.addressText,created.body.addressText);assert.equal(edited.body.note,'Ghi chú chỉnh sửa QA');assert.equal(edited.body.latitude,created.body.latitude);assert.equal(edited.body.longitude,created.body.longitude);
    // Mark a pre-existing custom-label address default, preserving its complete payload.
    const original={...s.addresses.find(a=>a.id===s.second)};await row(p,s.second).getByRole('button',{name:'Đặt mặc định'}).click();
    await expect.poll(()=>s.addresses.find(a=>a.id===s.second).defaultAddress).toBe(true);
    await expect(row(p,s.second)).toContainText('Mặc định');
    const defaultWrite=s.writes.at(-1);assert.equal(defaultWrite.ifMatch,'"v'+original.version+'"');
    const {id:_,version:__,...payload}=original;assert.deepEqual(defaultWrite.body,{...payload,defaultAddress:true});
    await row(p,id).getByRole('button',{name:/Xóa địa chỉ/}).click();
    await expect(row(p,id)).toHaveCount(0);assert.equal(s.addresses.length,2);assert.equal(s.writes.at(-1).method,'DELETE');
    // Stale edit must fail rather than overwrite newer saved information.
    await row(p,s.second).getByRole('button',{name:/Sửa địa chỉ/}).click();await expect(form(p)).toBeVisible();
    const stale=s.addresses.find(a=>a.id===s.second);stale.version++;const previous=stale.note;
    await note(p).fill('Không được ghi đè');await save(p).click();
    await expect(form(p).getByRole('alert')).toContainText(/cập nhật|tải lại/);assert.equal(stale.note,previous);
    await verifyOwner(s);await assertWidth(p);await noOrder(p,s);
  });
  await run('search',390,{dark:true,gps:'denied'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);
    await expect(p.locator('html')).toHaveClass(/dark/);await fillPerson(p);await assertTheme(p,true);
    await textField(p).fill('Địa chỉ nhận QA độc lập');await expect(queryField(p)).toBeEnabled();await queryField(p).fill('Địa danh QA cũ');await delay(700);assert.equal(s.searchCalls.length,0);
    s.searchGate=gate();await search(p).click();await expect.poll(()=>s.searchCalls.length).toBe(1);
    await queryField(p).fill('Địa danh QA muốn tìm');s.searchGate.release();await delay(400);
    await expect(form(p).getByTestId('address-search-results')).toHaveCount(0);
    await search(p).click();await expect.poll(()=>s.searchCalls.length).toBe(2);assert.deepEqual(s.searchCalls[1].body,{query:'Địa danh QA muốn tìm'});
    await expect(textField(p)).toHaveValue('Địa chỉ nhận QA độc lập');
    await expect(form(p).getByText(poiAddress,{exact:false})).toBeVisible();
    const choose=form(p).getByRole('button',{name:/Chọn vị trí:/});await choose.focus();await choose.press('Enter');
    await expect(confirm(p)).not.toBeChecked();
    // Selection and suggestion are explicit. If separate acceptance exists, use it.
    await expect(suggest(p)).toBeVisible();await expect(textField(p)).toHaveValue('Địa chỉ nhận QA độc lập');await suggest(p).click();
    await expect(textField(p)).toHaveValue(poiAddress);
    await expect(form(p).getByRole('link',{name:/QA geocoder/})).toBeVisible();
    await form(p).getByText('Khác',{exact:true}).click();await expect(form(p).getByRole('radio',{name:'Khác'})).toBeChecked();await form(p).locator('#addr-label').fill('Nhà kho QA mới');
    await confirm(p).focus();await confirm(p).press('Space');await expect(confirm(p)).toBeChecked();
    const created=await saveOnce(p,s);assert.equal(created.body.label,'Nhà kho QA mới');assert.equal(created.body.pinSource,'GEOCODED');
    assert.equal(created.body.latitude,poiPoint.latitude);assert.equal(created.body.longitude,poiPoint.longitude);
    await verifyOwner(s);await assertWidth(p);await noOrder(p,s);
  });
  await run('disabled',320,{dark:true,gps:'denied',tiles:'fail'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);await fillPerson(p);await textField(p).fill('Địa chỉ QA không dùng nhà cung cấp');
    await expect(form(p).getByText(/Tra cứu tên địa điểm hiện chưa khả dụng/)).toBeVisible();
    if(await search(p).count())await expect(search(p)).toBeDisabled();
    await gps(p).click();await expect(form(p).getByText(/Không lấy được vị trí thiết bị/)).toBeVisible();
    assert.equal(s.lookupCalls.length,0);assert.equal(s.searchCalls.length,0);
    await manualPoint(p,91,poiPoint.longitude);await expect(form(p).getByText(/Tọa độ chưa hợp lệ/)).toBeVisible();await expect(confirm(p)).toBeDisabled();assert.equal(s.writes.length,0);
    await manualPoint(p);
    await expect(confirm(p)).not.toBeChecked();await save(p).evaluate(el=>el.click());
    assert.equal(s.writes.length,0);
    await confirm(p).check();const created=await saveOnce(p,s);
    assert.equal(created.body.addressText,'Địa chỉ QA không dùng nhà cung cấp');assert.equal(created.body.pinSource,'USER_ADJUSTED');assert.equal(created.body.latitude,gpsPoint.latitude);assert.equal(created.body.longitude,gpsPoint.longitude);
    assert.equal(s.lookupCalls.length,0);assert.equal(s.searchCalls.length,0);await verifyOwner(s);await assertWidth(p);await noOrder(p,s);
  });
  await run('inaccurate',390,{gps:'inaccurate'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);await fillPerson(p);await textField(p).fill('Địa chỉ QA cần xác nhận');
    await gps(p).click();await expect(form(p).getByText(/1[.,]?250 m|độ chính xác thấp|sai số/i).first()).toBeVisible({timeout:20000});
    await expect(confirm(p)).not.toBeChecked();await expect(textField(p)).toHaveValue('Địa chỉ QA cần xác nhận');
    await save(p).evaluate(el=>el.click());assert.equal(s.writes.length,0);await clickMap(p);await confirm(p).check();
    await form(p).getByRole('button',{name:'Hủy'}).click();assert.equal(s.writes.length,0);await assertWidth(p);await noOrder(p,s);
  });
  await run('timeout',320,{gps:'timeout'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);await fillPerson(p);await textField(p).fill('Địa chỉ QA khi GPS hết giờ');
    await gps(p).click();await expect(form(p).getByText(/Không lấy được vị trí thiết bị/)).toBeVisible();
    assert.equal(s.lookupCalls.length,0);await expect(textField(p)).toHaveValue('Địa chỉ QA khi GPS hết giờ');
    await clickMap(p);await expect(confirm(p)).not.toBeChecked();await confirm(p).check();await form(p).getByRole('button',{name:'Hủy'}).click();
    assert.equal(s.writes.length,0);await assertWidth(p);await noOrder(p,s);
  });
  await run('lookup-fail',390,{gps:'native'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);await fillPerson(p);await textField(p).fill('Địa chỉ QA nhà cung cấp lỗi');
    await expect(queryField(p)).toBeEnabled();await queryField(p).fill('Địa điểm QA lỗi');await search(p).click();await expect.poll(()=>s.searchCalls.length).toBe(1);
    await expect(form(p).getByText(/Chưa thể tra cứu địa điểm/)).toBeVisible();
    await gps(p).click();await expect.poll(()=>s.lookupCalls.length).toBe(1);
    await expect(form(p).getByText(/Không tìm được địa chỉ từ ghim/)).toBeVisible();
    await expect(textField(p)).toHaveValue('Địa chỉ QA nhà cung cấp lỗi');await expect(confirm(p)).not.toBeChecked();
    await clickMap(p);await confirm(p).check();await form(p).getByRole('button',{name:'Hủy'}).click();
    assert.equal(s.writes.length,0);await verifyOwner(s);await assertWidth(p);await noOrder(p,s);
  });
  await run('quota',390,{gps:'native'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);await fillPerson(p);await textField(p).fill('Địa chỉ QA hạn mức');
    await expect(queryField(p)).toBeEnabled();await queryField(p).fill('Địa danh QA hạn mức');await search(p).click();await expect.poll(()=>s.searchCalls.length).toBe(1);
    await expect(form(p).getByText(/Chưa thể tra cứu địa điểm|Đã đạt giới hạn tra cứu/).first()).toBeVisible();
    await expect(textField(p)).toHaveValue('Địa chỉ QA hạn mức');await clickMap(p);await confirm(p).check();
    assert.equal(s.writes.length,0);await verifyOwner(s);await assertWidth(p);await noOrder(p,s);
  });
  await run('empty',390,{gps:'native'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);await fillPerson(p);await textField(p).fill('Địa chỉ QA không tìm thấy');
    await expect(queryField(p)).toBeEnabled();await queryField(p).fill('Địa danh QA trống');await search(p).click();await expect.poll(()=>s.searchCalls.length).toBe(1);
    await expect(form(p).getByText(/Không tìm thấy kết quả phù hợp/)).toBeVisible();
    await expect(textField(p)).toHaveValue('Địa chỉ QA không tìm thấy');await clickMap(p);await confirm(p).check();
    assert.equal(s.writes.length,0);await verifyOwner(s);await assertWidth(p);await noOrder(p,s);
  });
  await run('late-gps',390,{gps:'late'},async({s,page:p,openAccount})=>{
    await openAccount();await startAdd(p);await textField(p).fill('Địa chỉ QA đã chọn tay');
    await expect(form(p).getByTestId('address-pin-center')).toBeEnabled({timeout:30000});await gps(p).click();await clickMap(p);await confirm(p).check();await delay(1300);
    await expect(confirm(p)).toBeChecked();await expect(textField(p)).toHaveValue('Địa chỉ QA đã chọn tay');
    assert.equal(s.lookupCalls.length,0);assert.equal(s.writes.length,0);await assertWidth(p);await noOrder(p,s);
  });
  await run('checkout',390,{dark:true,gps:'native'},async({s,page:p,openCheckout})=>{
    await openCheckout();const picker=p.getByTestId('checkout-address-picker');
    await expect(p.getByTestId('checkout-commit-btn')).toBeEnabled({timeout:30000});
    assert.equal(s.previews.at(-1).addressId,s.first);const oldUrl=p.url();
    await picker.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();await expect(p.getByTestId('checkout-address-dialog')).toBeVisible();await assertTheme(p,true);
    const panelBg=await p.getByTestId('checkout-address-dialog').locator(':scope > div').nth(1).evaluate(el=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];});
    assert.ok(panelBg.slice(0,3).every(v=>v<90)&&panelBg[3]===255,'Dark dialog panel contrast: '+panelBg);
    await fillPerson(p);await textField(p).fill('Địa chỉ QA thêm lúc checkout');await note(p).fill('Ghi chú QA checkout');
    await clickMap(p);await confirm(p).check();const created=await saveOnce(p,s);assert.equal(created.body.note,'Ghi chú QA checkout');
    const id=s.addresses.find(a=>a.addressText.includes('thêm lúc checkout')).id;
    assert.equal(p.url(),oldUrl,'No route redirect during address edit');
    await expect(picker).toContainText('Địa chỉ QA thêm lúc checkout');
    await expect.poll(()=>s.previews.at(-1)?.addressId,{timeout:30000}).toBe(id);
    await expect(p.getByTestId('checkout-commit-btn')).toBeEnabled({timeout:30000});
    await expect.poll(()=>[...s.drafts.values()].some(x=>x.draft.addressId===id),{timeout:12000}).toBe(true);
    // Reload the same checkout; persisted selected address wins over an unrelated default.
    await p.reload({waitUntil:'domcontentloaded'});await expect(picker).toContainText('Địa chỉ QA thêm lúc checkout');
    await expect(p.getByTestId('checkout-commit-btn')).toBeEnabled({timeout:30000});
    assert.equal(s.previews.at(-1).addressId,id);assert.equal(s.previews.at(-1).paymentMethod,'COD');
    assert.equal(p.url(),oldUrl);assert.equal(s.writes.length,1);await verifyOwner(s);await assertWidth(p);await noOrder(p,s);
    await p.goto(origin+'/nearby',{waitUntil:'domcontentloaded'});
    const nearby=p.getByRole('combobox',{name:'Tâm tìm kiếm'});await expect(nearby.locator('option[value="'+id+'"]')).toHaveCount(1,{timeout:30000});await nearby.selectOption(id);
    await expect.poll(()=>s.requests.some(r=>r.path==='/api/v1/catalog/nearby'&&r.query.addressId===id&&!('lat'in r.query)&&!('lng'in r.query)),{timeout:12000}).toBe(true);
    await p.goto(origin+'/needs',{waitUntil:'domcontentloaded'});const need=p.locator('#need-location');
    await expect(need.locator('option[value="'+id+'"]')).toHaveCount(1,{timeout:30000});await need.selectOption(id);await expect(need).toHaveValue(id);
    assert.equal(s.writes.length,1);assert.ok(s.requests.every(r=>!(r.method==='POST'&&r.path==='/api/v1/me/need-requests')));
  });
  console.log('PASS address scenarios; no live addresses, geocoding traffic, orders or payments.');

}finally{await browser?.close();frontend?.kill();if(server.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}}
