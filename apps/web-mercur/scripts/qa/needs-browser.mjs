
// Local synthetic fixture only. Run --fixture then local Next using COVIE_API_INTERNAL_URL=http://127.0.0.1:34361 on 34362.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {existsSync,mkdirSync} from 'node:fs';
const origin='http://127.0.0.1:34362';
const marker='local-needs-fixture-v1';
const user={id:'00000000-0000-4000-8000-000000000001',displayName:'Fixture buyer',roles:['BUYER'],globalRoles:['BUYER']};
const seller={id:'shop-a',name:'Fixture shop',slug:'shop-a',status:'ACTIVE',currentUserRole:'OWNER'};
const categories=[{id:'cat-product',name:'Công nghệ',slug:'technology',catalogType:'PRODUCT',sortOrder:0,children:[]},{id:'cat-service',name:'Dịch vụ',slug:'service',catalogType:'SERVICE',sortOrder:1,children:[]}];
const address=[{id:'address-owned',label:'Nhà riêng',addressText:'Synthetic private address',latitude:10.8,longitude:106.7,version:1,defaultAddress:true}];
const expiry=new Date(Date.now()+86400000*3).toISOString(),created=new Date().toISOString();
const productNeed={id:'need-a',title:'Cần bàn làm việc',description:'Cần bàn làm việc chân gỗ',type:'PRODUCT',listingKind:'RESALE',categoryId:'cat-product',status:'ACTIVE',moderationStatus:'APPROVED',expiresAt:expiry,createdAt:created,responseCount:1,imageCount:1,requestedQuantity:2,areaLabel:'Thủ Đức',budgetMaxVnd:2000000,allowedActions:['CANCEL']};
const quote={id:'response-a',merchantId:'shop-a',merchantName:'Fixture shop',merchantLocationId:'matched-branch',merchantLocationName:'Chi nhánh đúng',status:'ACTIVE',version:1,items:[
 {id:'quote-item-a',locationVariantId:'offer-a',catalogItemId:'item-a',catalogItemName:'Desk A',variantId:'variant-a',priceAtResponse:{amount:1000000,currency:'VND'},currentPrice:{amount:1200000,currency:'VND'},available:true,actionable:true},
 {id:'quote-item-b',locationVariantId:'offer-b',catalogItemId:'item-b',catalogItemName:'Desk B',priceAtResponse:{amount:900000,currency:'VND'},available:false,actionable:false}
]};
const matched={need:productNeed,resolvedLocation:{id:'matched-branch',name:'Chi nhánh đúng'},buyerArea:{label:'Thủ Đức'},distanceMeters:3000,alreadyResponded:false,responseConstraints:{maxItems:1}};
const eligible={items:[{locationVariantId:'offer-a',catalogItemId:'item-a',variantId:'variant-a',catalogItemName:'Eligible desk',variantName:'Gỗ',currentPrice:{amount:1200000,currency:'VND'},available:true},{locationVariantId:'offer-c',catalogItemId:'item-c',variantId:'variant-c',catalogItemName:'Other desk',variantName:'Gỗ',currentPrice:{amount:1300000,currency:'VND'},available:true},{locationVariantId:'offer-b',catalogItemId:'item-b',catalogItemName:'Unavailable desk',available:false}],hasMore:false,maxResponseItems:1};
const data={
 '/api/v1/qa-needs-fixture':{marker},'/api/session':{user,status:'authenticated'},'/api/v1/me':user,'/api/v1/me/merchants':[seller],'/api/v1/auth/csrf':{token:'synthetic-only'},
 '/api/v1/categories/tree':categories,'/api/v1/categories':categories,'/api/v1/me/addresses':address,'/api/v1/me/need-requests/composer-capabilities':{enhancedWritesEnabled:true},
 '/api/v1/me/need-requests':{items:[productNeed],hasMore:false},'/api/v1/me/need-requests/need-a':productNeed,'/api/v1/me/need-requests/need-a/responses':{items:[quote],hasMore:false},
 '/api/v1/merchants/shop-a/need-requests':{items:[matched],hasMore:false},'/api/v1/merchants/shop-a/need-requests/need-a/eligible-items':eligible
};
if(process.argv.includes('--fixture')){
 createServer((req,res)=>{const url=new URL(req.url,origin);res.writeHead(req.method==='GET'?200:405,{'Content-Type':'application/json'});res.end(JSON.stringify(req.method==='GET'?data[url.pathname]??[]:{}))}).listen(34361,'127.0.0.1',()=>console.log('Read-only synthetic needs fixture 34361'));
}else{
 assert.deepEqual(await (await fetch(origin+'/api/v1/qa-needs-fixture')).json(),{marker});
 const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
 const executablePath=[process.env.CHROME_EXECUTABLE_PATH,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
 const browser=await chromium.launch({headless:true,executablePath});
 const errors=[];
 const dir=process.env.NEEDS_SCREEN_DIR;if(dir)mkdirSync(dir,{recursive:true});
 async function run(name,test){
  if(process.env.NEEDS_CASE_FILTER&&!new RegExp(process.env.NEEDS_CASE_FILTER,"i").test(name))return;
  const c=await browser.newContext({serviceWorkers:'block'});try{
   await c.addCookies([{name:'covie_qa',value:'synthetic-only',url:origin}]);
   const p=await c.newPage();
   await p.route('**/*',route=>{const r=route.request(),u=new URL(r.url());if(u.origin!==origin||r.method()!=='GET')return route.abort();if(u.pathname==='/api/session'||u.pathname.startsWith('/api/v1/'))return route.fulfill({json:data[u.pathname]??[]});return route.continue()});
   await test(p,expect);console.log('PASS:',name);
  }catch(e){errors.push(name);console.error('FAIL:',name,e.message);if(dir)await c.pages()[0]?.screenshot({path:dir+'/failure-'+errors.length+'.png',fullPage:true}).catch(()=>{});}
  finally{await c.close()}
 }
 async function composer(p,kind,cat){
  await p.goto(origin+'/needs',{waitUntil:'domcontentloaded',timeout:120000});
  const group=p.getByRole('radiogroup',{name:'Loại nhu cầu'});
  await expect(group).toBeVisible({timeout:120000});await group.getByText(kind,{exact:true}).click();
  await p.getByLabel('Bạn cần tìm gì?').fill('Tìm một sản phẩm phù hợp với mô tả chi tiết.');
  await p.locator('#need-category').selectOption(cat,{timeout:120000});
 }
 try{
 await run('Explicit category and location; resale photo and budget wire',async(p,expect)=>{
  const writes=[];
  await p.route('**/api/v1/me/need-requests',r=>r.request().method()==='POST'?(writes.push({body:r.request().postDataJSON(),key:r.request().headers()['idempotency-key']}),r.fulfill({status:201,json:{...productNeed,id:'created-a'}})):r.fulfill({json:data['/api/v1/me/need-requests']}));
  await composer(p,'Đồ thanh lý','cat-product');
  assert.equal(await p.locator('#need-location').inputValue(),'');
  await p.getByTestId('need-submit-btn').click();await expect(p.getByRole('alert').first()).toContainText('Chọn địa chỉ');assert.equal(writes.length,0);
  await p.locator('#need-location').selectOption('address-owned');
  await p.getByText('Ngân sách (tùy chọn)',{exact:true}).click();await p.getByLabel('Từ (VNĐ)').fill('1000000');await p.getByLabel('Đến (VNĐ)').fill('2000000');
  const png=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=600;const x=c.getContext('2d');x.fillStyle='#9a785a';x.fillRect(0,0,800,600);return c.toDataURL('image/png').split(',')[1]});
  await p.locator('input[type="file"]').setInputFiles({name:'reference.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await expect(p.getByRole('button',{name:'Bỏ ảnh 1'})).toBeVisible({timeout:120000});
  await p.getByTestId('need-submit-btn').click();await expect.poll(()=>writes.length).toBe(1);
  const b=writes[0].body;assert.equal(b.type,'PRODUCT');assert.equal(b.listingKind,'RESALE');assert.equal(b.addressId,'address-owned');assert.ok(!('lat'in b)&&!('lng'in b));assert.equal(b.budgetMinVnd,1000000);assert.equal(b.budgetMaxVnd,2000000);assert.ok(!('requestedQuantity'in b));assert.ok(writes[0].key);
  const jpeg=Buffer.from(b.referenceImages[0],'base64');assert.equal(jpeg[0],255);assert.equal(jpeg[1],216);assert.ok(jpeg.length<=262144);assert.ok(!b.referenceImages[0].startsWith('data:'));
  await expect(p.getByText('Đã đăng nhu cầu.',{exact:false})).toBeVisible();
 });
 await run('Disabled server capability still supports simple service without enhanced fields',async(p,expect)=>{
  await p.route('**/api/v1/me/need-requests/composer-capabilities',r=>r.fulfill({json:{enhancedWritesEnabled:false}}));
  let body;await p.route('**/api/v1/me/need-requests',r=>r.request().method()==='POST'?(body=r.request().postDataJSON(),r.fulfill({status:201,json:{...productNeed,type:'SERVICE'}})):r.fulfill({json:{items:[],hasMore:false}}));
  await composer(p,'Dịch vụ','cat-service');
  await expect(p.getByRole('radio',{name:'Đồ thanh lý'})).toHaveCount(0);
  await expect(p.getByText('Ngân sách (tùy chọn)',{exact:true})).toHaveCount(0);
  await p.locator('#need-location').selectOption('address-owned');await p.getByTestId('need-submit-btn').click();await expect.poll(()=>body?.type).toBe('SERVICE');
  for(const k of ['listingKind','budgetMinVnd','budgetMaxVnd','desiredOn','referenceImages','requestedQuantity'])assert.ok(!(k in body),k);
 });
 await run('Gate disabled after entering extras preserves original content',async(p,expect)=>{
  let count=0;await p.route('**/api/v1/me/need-requests',r=>r.request().method()==='POST'?(count++,r.fulfill({status:503,json:{error:{code:'NEED_ENHANCED_WRITES_DISABLED',message:'Tính năng đang tạm dừng'}}})):r.fulfill({json:data['/api/v1/me/need-requests']}));
  await composer(p,'Đồ thanh lý','cat-product');await p.locator('#need-location').selectOption('address-owned');
  await p.getByTestId('need-submit-btn').click();await expect.poll(()=>count).toBe(1);
  await expect(p.getByLabel('Bạn cần tìm gì?')).toHaveValue('Tìm một sản phẩm phù hợp với mô tả chi tiết.');
  await expect(p.getByText('Tính năng bổ sung đang tạm dừng.',{exact:false})).toBeVisible();await p.getByTestId('need-submit-btn').click();assert.equal(count,1);
 });
 await run('Buyer detail shows current vs quoted price, blocks unavailable and pending',async(p,expect)=>{
  await p.goto(origin+'/needs/need-a',{waitUntil:'domcontentloaded',timeout:120000});
  await expect(p.getByText('Giá đã thay đổi.',{exact:false})).toBeVisible({timeout:120000});
  await expect(p.getByRole('link',{name:'Đặt theo báo giá'})).toHaveCount(1);
  await expect(p.getByRole('link',{name:'Đặt theo báo giá'})).toHaveAttribute('href','/checkout?needRequestId=need-a&needResponseItemId=quote-item-a');
  await expect(p.getByText('Mặt hàng hiện không khả dụng.')).toBeVisible();
  await p.route('**/api/v1/me/need-requests/need-a',r=>r.fulfill({json:{...productNeed,moderationStatus:'PENDING'}}));
  await p.reload();await expect(p.getByText('Chờ duyệt',{exact:true})).toBeVisible({timeout:120000});await expect(p.getByRole('link',{name:'Đặt theo báo giá'})).toHaveCount(0);
 });
 await run('Seller matched branch, no fake default, live price, stable retry',async(p,expect)=>{
  let reads=[],writes=[];
  await p.route('**/api/v1/merchants/shop-a/need-requests/need-a/eligible-items?*',r=>{reads.push(new URL(r.request().url()).searchParams.get('locationId'));return r.fulfill({json:eligible})});
  await p.route('**/api/v1/need-requests/need-a/responses',r=>{writes.push({key:r.request().headers()['idempotency-key'],body:r.request().postDataJSON()});return writes.length===1?r.abort():r.fulfill({status:201,json:quote})});
  await p.goto(origin+'/seller/needs',{waitUntil:'domcontentloaded',timeout:120000});
  await p.getByTestId('seller-quote-btn-need-a').click({timeout:120000});
  const form=p.getByTestId('seller-quote-form');
  await expect(form.getByLabel('Ghi chú báo giá (tùy chọn)')).toHaveValue('');
  await expect(form.getByRole('checkbox',{name:/Eligible desk/})).not.toBeChecked();
  await expect(form.getByRole('checkbox',{name:/Unavailable desk/})).toBeDisabled();
  await form.getByRole('checkbox',{name:/Eligible desk/}).check();
  await expect(form.getByRole('checkbox',{name:/Other desk/})).toBeDisabled();
  await form.getByTestId('seller-quote-submit').click();await expect.poll(()=>writes.length).toBe(1);
  await expect(form.getByTestId('seller-quote-submit')).toHaveText('Thử lại yêu cầu trước');
  await form.getByTestId('seller-quote-submit').click();await expect.poll(()=>writes.length).toBe(2);
  assert.deepEqual(reads,['matched-branch']);assert.equal(writes[0].body.merchantLocationId,'matched-branch');assert.deepEqual(writes[0].body.locationVariantIds,['offer-a']);assert.equal(writes[0].key,writes[1].key);assert.deepEqual(writes[0].body,writes[1].body);assert.ok(!('note'in writes[0].body));
  await expect(form.getByText('Đã ghi nhận báo giá.',{exact:false})).toBeVisible();
 });
 await run('Responsive buyer composer and cards in both themes',async(p,expect)=>{
  for(const width of [320,390,768,1490]){
   await p.setViewportSize({width,height:900});
   for(const theme of ['light','dark']){
    await p.emulateMedia({colorScheme:theme});
    await p.goto(origin+'/needs',{waitUntil:'domcontentloaded',timeout:120000});
    await expect(p.getByRole('radio',{name:'Đồ thanh lý'})).toHaveCount(1,{timeout:120000});
    await expect(p.getByTestId('need-card-need-a')).toBeVisible();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow at '+width+' '+theme);
    if(dir&&(width===320||width===1490))await p.screenshot({path:dir+'/needs-'+width+'-'+theme+'.png',fullPage:true});
   }
  }
 });

 await run('Existing pending order requires explicit additional order choice',async(p,expect)=>{
  await p.route('**/api/v1/me/need-requests/need-a',r=>r.fulfill({json:{...productNeed,relatedOrders:[{id:'pending-order',orderCode:'CV-REAL-1',status:'PENDING_CONFIRMATION',createdAt:created}],hasMoreRelatedOrders:false}}));
  await p.goto(origin+'/needs/need-a',{waitUntil:'domcontentloaded',timeout:120000});
  await expect(p.getByRole('link',{name:/CV-REAL-1/})).toHaveAttribute('href','/orders/pending-order',{timeout:120000});
  await expect(p.getByText('Bạn có đơn đang chờ cửa hàng xác nhận.',{exact:false})).toBeVisible();
  await expect(p.getByRole('link',{name:'Đặt theo báo giá'})).toHaveCount(0);
  await p.getByRole('button',{name:'Tôi muốn đặt thêm một đơn'}).click();
  await expect(p.getByRole('link',{name:'Đặt thêm đơn'})).toHaveAttribute('href','/checkout?needRequestId=need-a&needResponseItemId=quote-item-a');
 });
 await run('Explicit device location uses only authorized fixture GPS point',async(p,expect)=>{
  await p.context().grantPermissions(['geolocation'],{origin});
  await p.context().setGeolocation({latitude:10.81,longitude:106.72});
  let payload;await p.route('**/api/v1/me/need-requests',r=>r.request().method()==='POST'?(payload=r.request().postDataJSON(),r.fulfill({status:201,json:productNeed})):r.fulfill({json:{items:[],hasMore:false}}));
  await composer(p,'Sản phẩm','cat-product');await p.getByRole('button',{name:'Dùng vị trí hiện tại'}).click();
  await expect(p.locator('#need-location')).toHaveValue('device');
  await p.getByTestId('need-submit-btn').click();await expect.poll(()=>payload?.lat).toBe(10.81);assert.equal(payload.lng,106.72);assert.ok(!('addressId'in payload));
 });
 await run('Buyer chat references response ID not need or merchant',async(p,expect)=>{
  let payload;await p.route('**/api/v1/chat/rooms',r=>{if(r.request().method()!=='POST')return r.fulfill({json:[]});payload=r.request().postDataJSON();return r.fulfill({status:422,json:{error:{message:'Synthetic stop before conversation creation'}}})});
  await p.goto(origin+'/needs/need-a',{waitUntil:'domcontentloaded',timeout:120000});
  await p.getByRole('button',{name:'Nhắn cửa hàng'}).click({timeout:120000});
  await expect.poll(()=>payload?.subjectId).toBe('response-a');assert.equal(payload.topic,'NEED');
 });
 await run('Seller quote and matched need panel mobile/tablet/desktop fit',async(p,expect)=>{
  await p.goto(origin+'/seller/needs',{waitUntil:'domcontentloaded',timeout:120000});
  await p.getByTestId('seller-quote-btn-need-a').click({timeout:120000});
  await expect(p.getByTestId('seller-quote-form')).toBeVisible();
  for(const width of [320,390,768,1490]){
   await p.setViewportSize({width,height:900});
   const box=await p.getByTestId('seller-quote-form').boundingBox();assert.ok(box&&box.width<=width,'Seller quote panel exceeds viewport '+width);
   assert.ok(await p.getByTestId('seller-quote-form').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Seller quote panel inner overflow '+width);
   if(dir&&(width===390||width===1490))await p.screenshot({path:dir+'/seller-'+width+'.png',fullPage:true});
  }
 });

 await run('Fresh detail read discovers a new pending order before checkout',async(p,expect)=>{
  let pending=false;
  await p.route('**/api/v1/me/need-requests/need-a',r=>r.fulfill({json:pending?{...productNeed,relatedOrders:[{id:'new-order',orderCode:'CV-NEW',status:'PENDING_CONFIRMATION'}]}:productNeed}));
  await p.goto(origin+'/needs/need-a',{waitUntil:'domcontentloaded',timeout:120000});
  const link=p.getByRole('link',{name:'Đặt theo báo giá'});await expect(link).toBeVisible({timeout:120000});pending=true;
  await link.click();await expect(p.getByRole('link',{name:/CV-NEW/})).toBeVisible();assert.ok(p.url().endsWith('/needs/need-a'));
  await expect(p.getByRole('button',{name:'Tôi muốn đặt thêm một đơn'})).toBeVisible();
 });
 await run('Unknown create result retries exact original payload and expiry',async(p,expect)=>{
  const writes=[];await p.route('**/api/v1/me/need-requests',r=>{
   if(r.request().method()!=='POST')return r.fulfill({json:{items:[],hasMore:false}});
   writes.push({key:r.request().headers()['idempotency-key'],body:r.request().postDataJSON()});
   return writes.length===1?r.abort():r.fulfill({status:201,json:productNeed})
  });
  await composer(p,'Sản phẩm','cat-product');await p.locator('#need-location').selectOption('address-owned');await p.getByTestId('need-submit-btn').click();
  await expect(p.getByTestId('need-submit-btn')).toHaveText('Kiểm tra lại lần đăng trước');
  await expect(p.getByLabel('Bạn cần tìm gì?')).toBeDisabled();await p.waitForTimeout(500);await p.getByTestId('need-submit-btn').click();
  await expect.poll(()=>writes.length).toBe(2);assert.equal(writes[0].key,writes[1].key);assert.deepEqual(writes[0].body,writes[1].body);
 });
 await run('Seller existing quote opens exact branch; edit uses version; withdraw uses key',async(p,expect)=>{
  const state={...quote,items:[quote.items[0]],note:'Ghi chú ban đầu'};
  let edited,withdrawn,lookup;
  await p.route('**/api/v1/merchants/shop-a/need-requests?*',r=>r.fulfill({json:{items:[{...matched,alreadyResponded:true}],hasMore:false}}));
  await p.route('**/api/v1/merchants/shop-a/need-requests/need-a/response?*',r=>{lookup=new URL(r.request().url()).searchParams.get('locationId');return r.fulfill({json:state})});
  await p.route('**/api/v1/need-requests/need-a/responses/response-a',r=>{edited={headers:r.request().headers(),body:r.request().postDataJSON()};return r.fulfill({json:{...state,note:edited.body.note,version:2}})});
  await p.route('**/api/v1/need-requests/need-a/responses/response-a/withdraw',r=>{withdrawn=r.request().headers()['idempotency-key'];return r.fulfill({json:{...state,status:'WITHDRAWN',version:3}})});
  await p.goto(origin+'/seller/needs',{waitUntil:'domcontentloaded',timeout:120000});await p.getByTestId('seller-quote-btn-need-a').click({timeout:120000});
  const form=p.getByTestId('seller-quote-form');await expect(form.getByLabel('Ghi chú báo giá (tùy chọn)')).toHaveValue('Ghi chú ban đầu');assert.equal(lookup,'matched-branch');
  await form.getByLabel('Ghi chú báo giá (tùy chọn)').fill('Thông tin đã được xác nhận');await form.getByTestId('seller-quote-submit').click();
  await expect.poll(()=>edited?.headers['if-match']).toBe('"v1"');assert.deepEqual(edited.body.locationVariantIds,['offer-a']);
  await form.getByRole('button',{name:'Rút báo giá'}).click();await form.getByRole('button',{name:'Xác nhận rút'}).click();
  await expect.poll(()=>Boolean(withdrawn)).toBe(true);await expect(form.getByText('Đã rút báo giá.',{exact:true})).toBeVisible();
 });

 await run('Needs active nav identifies exact page and detail in desktop and mobile',async(p,expect)=>{
  for(const [path,current] of [['/needs','page'],['/needs/need-a','location']]){
   await p.setViewportSize({width:1490,height:900});
   await p.goto(origin+path,{waitUntil:'domcontentloaded',timeout:120000});
   await expect(p.getByTestId('header-needs-link')).toHaveAttribute('aria-current',current,{timeout:120000});
   const desktopStyle=await p.getByTestId('header-needs-link').evaluate(el=>({weight:getComputedStyle(el).fontWeight,background:getComputedStyle(el).backgroundColor}));
   assert.ok(Number(desktopStyle.weight)>=600);assert.notEqual(desktopStyle.background,'rgba(0, 0, 0, 0)');
   await p.setViewportSize({width:390,height:900});
   await p.goto(origin+path,{waitUntil:'domcontentloaded',timeout:120000});
   await expect(p.getByTestId(path==='/needs'?'need-card-need-a':'need-response-card-response-a')).toBeVisible({timeout:120000});
   await p.getByTestId('mobile-menu-trigger').click();
   await expect(p.getByTestId('mobile-nav-drawer')).toBeVisible({timeout:120000});
   await expect(p.getByTestId('mobile-nav-needs')).toHaveAttribute('aria-current',current);
   await expect(p.getByTestId('mobile-nav-needs')).toBeVisible();
   const mobileStyle=await p.getByTestId('mobile-nav-needs').evaluate(el=>({weight:getComputedStyle(el).fontWeight,background:getComputedStyle(el).backgroundColor}));
   assert.ok(Number(mobileStyle.weight)>=600);assert.notEqual(mobileStyle.background,'rgba(0, 0, 0, 0)');
  }
  await p.setViewportSize({width:1490,height:900});await p.goto(origin+'/categories',{waitUntil:'domcontentloaded',timeout:120000});
  await expect(p.getByTestId('header-needs-link')).toBeAttached();assert.equal(await p.getByTestId('header-needs-link').getAttribute('aria-current'),null);
 }); }finally{await browser.close()}
 if(errors.length)process.exitCode=1;
}
