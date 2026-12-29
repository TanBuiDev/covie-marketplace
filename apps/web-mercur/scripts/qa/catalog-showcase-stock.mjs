// Local-only fixture and browser regression with former showcase IDs.
// Start with --fixture, then Next on http://127.0.0.1:34822, using
// COVIE_API_INTERNAL_URL=http://127.0.0.1:34821. All writes intercepted or rejected.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
const origin='http://127.0.0.1:34822';
const former='01a2a402-453e-74a1-9b4c-31579b05e3c6';
const real='66666666-6666-4666-8666-666666666665';
const merchant={id:'shop-a',name:'QA Shop',slug:'qa'};
const money=amount=>({amount,currency:'VND'});
const make=(id,name,stock,price=17000,kind='STANDARD',type='PRODUCT')=>{
 const v=id+'-v1',offer={locationVariantId:id+'-offer',price:money(price),available:stock!==0,stockQuantity:stock};
 return {id,name,slug:id,type,listingKind:kind,merchant,inStock:stock!==0,priceFrom:money(price),variantId:v,locationId:'branch-a',resolvedLocation:{id:'branch-a',name:'QA branch',addressText:'QA address'},description:'QA only',media:[],variants:[{id:v,name:'Nhỏ',defaultVariant:true,optionValueIds:[],offer}]};
};
const live=make(former,'Cua gạch Cà Mau',7);
live.variants.push({id:former+'-v2',name:'Lớn',optionValueIds:[],offer:{locationVariantId:former+'-offer2',price:money(20000),available:false,stockQuantity:0}});
const rows=[live,make('zero','Hết tồn kho',0),make('resale','Thanh lý ghế',1,100000,'RESALE'),
 make('untracked','Nguồn không theo dõi tồn',null),make('service','Sửa đàn',null,40000,'STANDARD','SERVICE'),
 make(real,'Gạo hữu cơ',48),make('review-failed','Đánh giá gặp lỗi',7),...['promo-1','promo-2','promo-3'].map((id,i)=>make(id,'Ưu đãi '+i,5,60000))];
const now=Date.now();
for(const row of rows.slice(-3)){
 const promo={originalPrice:row.priceFrom,promotionalPrice:money(45000),startsAt:new Date(now-60000).toISOString(),endsAt:new Date(now+3600000).toISOString(),evaluatedAt:new Date(now).toISOString()};
 row.promotion=promo;row.variants[0].offer.promotion=promo;
}
const genuine={id:'review-1',rating:3,comment:'Existing verified QA review',reviewer:{displayName:'Người mua QA'},verifiedPurchase:true,createdAt:'2026-12-23T00:00:00Z'};
const posts=[];
function fixture(path){
 if(path==='/api/v1/qa-live-catalog')return {fixture:'live-catalog-no-writes'};
 if(path==='/api/v1/catalog/items')return {page:{items:rows,hasMore:false,pageNumber:1,pageSize:24,totalItems:rows.length,totalPages:1}};
 if(path.endsWith('/suggestions'))return [];
 if(path==='/api/v1/catalog/items/'+real+'/reviews')return {items:[genuine],rating:{averageRating:3,reviewCount:1}};
 if(path.endsWith('/reviews'))return {items:[],rating:{averageRating:0,reviewCount:0}};
 for(const it of rows)if(path==='/api/v1/catalog/items/'+it.id)return it;
 if(path==='/api/v1/catalog/items/ratings')return Object.fromEntries(rows.map(item=>[item.id,item.id===real?{averageRating:3,reviewCount:1}:{averageRating:0,reviewCount:0}]));
 if(path.endsWith('/slots'))return {configured:false,minutes:30,capacity:1,slots:[]};
 if(path==='/api/v1/auth/csrf')return {token:'synthetic-only'};
 if(path==='/api/v1/me')return {id:'qa-buyer',displayName:'QA Buyer',roles:['BUYER']};
 if(path==='/api/v1/chat/rooms')return [];
 if(path.includes('location-areas')||path.endsWith('/categories')||path.endsWith('/categories/tree')||path.includes('/me/')||path.includes('/favorites'))return [];
 return {};
}
if(process.argv.includes('--fixture')){
 createServer((req,res)=>{
  const path=new URL(req.url,origin).pathname;
  if(req.method!=='GET'){posts.push(path);res.writeHead(405);return res.end('No writes accepted');}
  res.setHeader('content-type','application/json');
  if(path==='/api/v1/catalog/items/review-failed/reviews'){res.statusCode=503;return res.end(JSON.stringify({message:'QA read unavailable'}));}
  return res.end(JSON.stringify(path==='/api/v1/qa-writes'?posts:fixture(path)));
 }).listen(34821,'127.0.0.1',()=>console.log('isolated live catalog fixture ready'));
}else{
 assert.deepEqual(await(await fetch(origin+'/api/v1/qa-live-catalog')).json(),{fixture:'live-catalog-no-writes'});
 const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
 const chrome=process.env.COVIE_PLAYWRIGHT_CHROME||[chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
 const browser=await chromium.launch({headless:true,executablePath:chrome});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  await context.addCookies([{name:'qa_session',value:'qa-only',url:origin}]);
  const page=await context.newPage(),writes=[],errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin!==origin)return r.abort();
   if(req.method()!=='GET'){
    if(u.pathname==='/api/v1/me/carts/items'&&req.method()==='POST'){
     writes.push(req.postDataJSON());return r.fulfill({json:{id:'fixture-cart'}});
    }
    return r.fulfill({status:405,json:{message:'read-only synthetic fixture'}});
   }
   return r.continue();
  });
  const go=async(url)=>page.goto(origin+url,{waitUntil:'domcontentloaded',timeout:180000});
  const open=async(id)=>{await go('/products/'+id);await expect(page.getByTestId('pdp-rating')).toBeVisible({timeout:60000});};
  await go('/categories');await expect(page.getByTestId('enterprise-product-card')).toHaveCount(rows.length,{timeout:60000});
  await expect(page.getByTestId('promo-ribbon')).toHaveCount(3);
  await expect(page.getByTestId('card-example-rating')).toHaveCount(0);
  const card=page.getByTestId('enterprise-product-card').filter({hasText:'Cua gạch Cà Mau'});
  await expect(card.getByTestId('card-rating')).toContainText('Chưa có đánh giá');
  await expect(card.getByTestId('card-add-to-cart')).toBeEnabled();
  await open(former);
  await expect(page.getByTestId('pdp-example-total')).toHaveCount(0);
  await expect(page.getByText('Còn 7 tại chi nhánh',{exact:true})).toBeVisible();
  await expect(page.getByTestId('pdp-rating')).toContainText('Chưa có đánh giá');
  await expect(page.getByRole('radio',{name:/Lớn/})).toBeDisabled();
  await expect(page.getByText('Cửa hàng chưa đăng ảnh cho mặt hàng này.')).toBeVisible();
  await page.waitForLoadState('networkidle',{timeout:30000});
  await page.getByRole('button',{name:'Tăng số lượng Cua gạch Cà Mau'}).click();
  await expect(page.getByRole('textbox',{name:'Số lượng Cua gạch Cà Mau'})).toHaveValue('2');
  await page.getByTestId('pdp-add-to-cart').click();
  await expect.poll(()=>writes.length,{timeout:15000}).toBe(1);
  assert.deepEqual(writes[0],{locationVariantId:former+'-offer',quantity:2});
  await open('zero');await expect(page.getByTestId('pdp-add-to-cart')).toBeDisabled();
  await expect(page.getByRole('textbox',{name:/Số lượng/})).toBeDisabled();
  await open('resale');await expect(page.getByTestId('pdp-add-to-cart')).toBeEnabled();
  await expect(page.getByRole('button',{name:/Tăng số lượng/})).toBeDisabled();
  await open('untracked');await expect(page.getByTestId('pdp-add-to-cart')).toBeEnabled();
  await expect(page.getByText('Sẵn sàng tại chi nhánh',{exact:true})).toBeVisible();
  await open('service');await expect(page.getByTestId('pdp-add-to-cart')).toBeEnabled({timeout:30000});
  await expect(page.getByRole('textbox',{name:/Số lượng/})).toHaveCount(0);
  await page.getByTestId('pdp-add-to-cart').click();
  await expect.poll(()=>writes.length,{timeout:15000}).toBe(2);
  assert.deepEqual(writes[1],{locationVariantId:'service-offer',quantity:1});
  await open(real);await expect(page.getByTestId('pdp-rating')).toContainText('3.0/5');
  await expect(page.getByText('Đã mua hàng',{exact:true})).toHaveCount(1);
  await open('review-failed');await expect(page.getByTestId('pdp-rating')).toContainText('Tạm thời chưa tải được đánh giá');
  await expect(page.getByTestId('catalog-reference-reviews')).toHaveCount(0);
  await open('promo-1');await expect(page.getByTestId('pdp-promo-price')).toContainText('45.000');
  await expect(page.getByTestId('pdp-add-to-cart')).toBeEnabled();
  // Checkout must use the server's response, not a display-only product total.
  const quotes=[];
  await page.route('**/api/v1/me/carts',r=>r.fulfill({json:[{id:'qa-cart',version:1,cartType:'PRODUCT',merchantName:'QA Shop',items:[{id:'qa-line',locationVariantId:former+'-offer',itemName:live.name,quantity:2,priceSnapshot:17000}]}]}));
  await page.route('**/api/v1/me/addresses',r=>r.fulfill({json:[{id:'qa-address',label:'QA address',addressText:'Synthetic only'}]}));
  await page.route('**/api/v1/checkouts/preview',r=>{
   assert.equal(r.request().method(),'POST');quotes.push(r.request().postDataJSON());
   return r.fulfill({json:{checkoutToken:'synthetic-quote',subtotal:34000,shippingFee:12000,total:46000}});
  });
  await go('/checkout');await expect(page.getByTestId('checkout-preview-btn')).toBeEnabled({timeout:30000});
  await expect(page.getByTestId('checkout-commit-btn')).toBeDisabled();
  await page.getByTestId('checkout-preview-btn').click();await expect.poll(()=>quotes.length).toBe(1);
  assert.deepEqual(quotes[0].source,{type:'CART',cartId:'qa-cart'});
  await expect(page.getByTestId('checkout-preview-summary')).toContainText('46.000');
  await expect(page.getByTestId('checkout-commit-btn')).toBeEnabled();
  await page.getByRole('radio',{name:'Chuyển khoản thỏa thuận'}).click();
  await expect(page.getByTestId('checkout-commit-btn')).toBeDisabled();
  await expect(page.getByTestId('checkout-preview-summary')).toHaveCount(0);
  // The production DealService feed has no inStock field; its location-bound quote
  // is already availability-checked. It must still show all three sale cards.
  const saleRows=rows.slice(-3).map(({inStock,merchant,...item})=>({...item,variantName:item.variants[0].name}));
  await page.route('**/api/v1/catalog/deals',r=>r.fulfill({json:{enabled:true,serverNow:new Date(now).toISOString(),offers:[{
   deal:{id:'qa-deal',kind:'SALE',state:'ACTIVE',merchantId:merchant.id,merchantName:merchant.name,code:'QA-ONLY',title:'QA sale',discountType:'PERCENT',discountValue:25,minimum:0,minQuantity:1,startsAt:new Date(now-60000).toISOString(),endsAt:new Date(now+3600000).toISOString(),itemIds:saleRows.map(x=>x.id)},
   products:Object.fromEntries(saleRows.map(x=>[x.id,x.name])),productCards:saleRows
  }]}}));
  await go('/deals');const deals=page.getByTestId('deals-product-grid');
  await expect(deals.getByTestId('promo-ribbon')).toHaveCount(3,{timeout:30000});
  await expect(deals.getByTestId('promo-price-info').first()).toContainText('45.000');
  await page.setViewportSize({width:390,height:844});await go('/categories');
  await expect(page.getByTestId('enterprise-product-card')).toHaveCount(rows.length);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  assert.deepEqual(await(await fetch(origin+'/api/v1/qa-writes')).json(),[]);
  console.log('PASS former showcase exact stock/cart payload, three promotions, sold-out, resale, untracked/service, reviews real/zero/error, missing photo, responsive');
  await context.close();
 }finally{await browser.close()}
}
