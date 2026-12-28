// Local browser regression: synthetic fixture, disposable source copy, no real API, cart or checkout.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
const origin='http://127.0.0.1:34822';
const id='01a2a402-453e-74a1-9b4c-31579b05e3c6';
const small='01a2a402-4544-7106-9dc5-6ab602fa26c7',large='01a2a402-4545-73c6-a51d-74e0df7fc8a6';
const make=(id,name,kind='STANDARD',type='PRODUCT')=>({id,name,slug:id,listingKind:kind,type,priceFrom:{amount:550000,currency:'VND'},merchant:{id:'shop-a',name:'QA Shop',slug:'qa'},description:'Local QA fixture',media:[],variants:[{id:small,name:'Cỡ vừa',offer:{locationVariantId:'offer-small',price:{amount:550000,currency:'VND'},available:false,stockQuantity:0}},{id:large,name:'Cỡ lớn',offer:{locationVariantId:'offer-large',price:{amount:590000,currency:'VND'},available:false,stockQuantity:0}}]});
const preview=make(id,'Cua gạch Cà Mau'),ordinary=make('ordinary','Sản phẩm thường'),resale=make('resale','Ghế','RESALE'),service=make('service','Sửa đàn','STANDARD','SERVICE');
const real=make('66666666-6666-4666-8666-666666666665','Gạo hữu cơ'); real.variants[0].offer.available=true; real.variants[0].offer.stockQuantity=48;
const genuine={id:'review-1',rating:3,comment:'Existing verified QA review',reviewer:{displayName:'Người mua QA'},verifiedPurchase:true,createdAt:'2026-12-23T00:00:00Z'};
const all=[preview,ordinary,resale,service,real], posts=[];
function fixture(path){
  if(path==='/api/v1/ui-showcase-fixture')return {name:'seller-catalog-showcase-local'};
  if(path==='/api/v1/catalog/items')return {page:{items:all,hasMore:false,pageNumber:1,pageSize:24,totalItems:all.length,totalPages:1}};
  if(path.endsWith('/suggestions'))return [];
  if(path==='/api/v1/catalog/items/'+real.id+'/reviews')return {items:[genuine],rating:{averageRating:3,reviewCount:1}};
  if(path.endsWith('/reviews'))return {items:[],rating:{averageRating:0,reviewCount:0}};
  for(const it of all)if(path==='/api/v1/catalog/items/'+it.id)return it;
  if(path==='/api/v1/categories/tree')return [{...fixture('/api/v1/categories')[0],children:fixture('/api/v1/categories?children')}];
  if(path==='/api/v1/catalog/items/ratings')return Object.fromEntries(all.map(item=>[item.id,item.id===real.id?{averageRating:3,reviewCount:1}:{averageRating:0,reviewCount:0}]));
  if(path==='/api/v1/categories?children')return [{id:'cat-sub',parentId:'cat-root',name:'Thực phẩm tươi',slug:'trai-cay-dac-san',catalogType:'PRODUCT',sortOrder:0}];
  if(path==='/api/v1/categories')return [{id:'cat-root',name:'Thực phẩm',slug:'thuc-pham',catalogType:'PRODUCT',sortOrder:0}];
  if(path.includes('location-areas')||path.includes('/me/'))return [];
  return {};
}
if(process.argv.includes('--fixture')){
  const s=createServer((req,res)=>{ const u=new URL(req.url,origin),p=u.pathname==='/api/v1/categories'&&u.searchParams.has('parentId')?u.pathname+'?children':u.pathname; if(req.method!=='GET')posts.push(p);res.writeHead(req.method==='GET'?200:405,{'content-type':'application/json'});res.end(JSON.stringify(p==='/api/v1/test-writes'?posts:fixture(p)));});
  s.listen(34821,'127.0.0.1',()=>console.log('isolated read-only fixture ready'));
}else{
  const expectStock=JSON.parse(readFileSync(new URL('../../src/lib/catalog-example-stock.json',import.meta.url),'utf8'))[id]; assert.ok(expectStock[small]>=2 && expectStock[large]>=2);
  const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
  assert.deepEqual(await (await fetch(origin+'/api/v1/ui-showcase-fixture')).json(),{name:'seller-catalog-showcase-local'});
  const p=process.env.CHROME_EXECUTABLE_PATH || [chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
  const browser=await chromium.launch({headless:true,executablePath:p});
  try{
    const ctx=await browser.newContext({serviceWorkers:'block'});const page=await ctx.newPage();const writes=[];
    await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.startsWith('/api/')&&r.request().method()!=='GET'){writes.push(u.pathname);return r.abort()}return r.continue()});
    await page.goto(origin,{timeout:120000,waitUntil:'domcontentloaded'});
    const noticeTop=page.getByTestId('catalog-experience-notice');const header=page.locator('header').first();await expect(noticeTop).toBeVisible({timeout:120000});await expect(header).toBeVisible();const nBox=await noticeTop.boundingBox(),hBox=await header.boundingBox();assert.ok(hBox.y>=nBox.y+nBox.height-1,'Header must not cover notice');
    await page.waitForLoadState('networkidle',{timeout:30000});await page.getByTestId('nav-cat-thuc-pham').hover();const menu=page.getByTestId('enterprise-mega-menu');await expect(menu).toBeVisible();const mBox=await menu.boundingBox();assert.ok(mBox.y>=nBox.y+nBox.height,'Mega menu must not cover notice');await page.keyboard.press('Escape');await expect(menu).toBeHidden();
    const card=page.getByTestId('enterprise-product-card').filter({hasText:'Cua gạch Cà Mau'}).first();
    const notice=page.getByTestId('catalog-experience-notice');await expect(notice).toBeVisible({timeout:120000});await expect(notice).toContainText('dữ liệu mô phỏng');await expect(notice).toContainText('Không thực hiện giao dịch thật.');
    const checkHomeNotice=async()=>{await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await expect(notice).toBeInViewport();await expect(notice).toBeVisible();await page.evaluate(()=>scrollTo({top:650,behavior:'instant'}));await expect(notice).toBeHidden();await page.evaluate(()=>scrollTo({top:220,behavior:'instant'}));await expect(notice).toBeHidden();await page.evaluate(()=>scrollTo({top:5,behavior:'instant'}));await expect(notice).toBeHidden();assert.equal(await page.evaluate(()=>scrollY),5);await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await expect(notice).toBeInViewport();await expect(notice).toBeVisible()};
    await checkHomeNotice();await page.setViewportSize({width:390,height:844});await checkHomeNotice();await page.setViewportSize({width:1440,height:900});
    await expect(card).toBeVisible({timeout:120000});await expect(card.getByTestId('card-example-rating')).toContainText('4,5');await expect(card.getByTestId('card-example-rating')).not.toContainText('Tham khảo');await expect(card.getByText('Xác minh',{exact:true})).toHaveCount(0);await expect(card.getByTestId('card-add-to-cart')).toHaveCount(0);
    const cardInfo=card.getByRole('button',{name:'Thông tin về đánh giá'});const cardSize=await card.boundingBox();await cardInfo.focus();await cardInfo.press('Enter');await expect(cardInfo).toHaveAttribute('aria-expanded','true');const popup=page.getByTestId('catalog-data-info-popover');await expect(popup).toHaveText('Điểm và đánh giá do CoVie tạo để minh họa, không phải đánh giá của khách đã mua.');assert.equal(new URL(page.url()).pathname,'/');assert.equal((await card.boundingBox()).height,cardSize.height,'Info must not expand a product card');await cardInfo.press('Escape');await expect(cardInfo).toHaveAttribute('aria-expanded','false');
    await card.getByRole('link',{name:'Xem sản phẩm: Cua gạch Cà Mau'}).click();
    await expect(page.getByRole('heading',{name:'Cua gạch Cà Mau',exact:true})).toBeVisible({timeout:120000});
    const badge=page.getByTestId('pdp-example-stock');await expect(badge).toHaveText('Có thể chọn: '+expectStock[small]);
    await expect(notice).toHaveCount(0);await expect(page.locator('#catalog-data-disclosure')).toContainText('dữ liệu mô phỏng');await expect(page.getByTestId('pdp-rating')).toContainText('4,5/5');await expect(page.getByTestId('pdp-rating')).not.toContainText('Tham khảo');await expect(page.getByTestId('pdp-rating')).toContainText('(2 đánh giá)');
    await expect(page.getByTestId('catalog-reference-reviews').getByRole('listitem')).toHaveCount(2);await expect(page.getByText('CoVie biên soạn',{exact:false})).toHaveCount(0);
    await expect(page.getByTestId('pdp-add-to-cart')).toHaveCount(0);
    // Wait until client navigation + session hydration settle; do not interact with a stale SSR node.
    await page.waitForLoadState('networkidle', {timeout: 30000});
    const stockInfo=page.getByRole('button',{name:'Thông tin về số lượng'});await stockInfo.click();await expect(popup).toHaveText('Số lượng dùng để trải nghiệm lựa chọn, không phải tồn kho bán thật.');await page.getByRole('heading',{name:'Cua gạch Cà Mau',exact:true}).click();await expect(stockInfo).toHaveAttribute('aria-expanded','false');
    const ratingInfo=page.getByTestId('pdp-rating').getByRole('button',{name:'Thông tin về đánh giá'});await ratingInfo.press('Space');await expect(ratingInfo).toHaveAttribute('aria-expanded','true');await expect(popup).toHaveText('Điểm và đánh giá do CoVie tạo để minh họa, không phải đánh giá của khách đã mua.');await ratingInfo.press('Escape');await expect(ratingInfo).toHaveAttribute('aria-expanded','false');
    await page.getByRole('radio',{name:/Cỡ lớn/}).click();await expect(badge).toContainText(String(expectStock[large]));
    await expect(page.getByTestId('pdp-active-price')).toContainText('590.000');
    const qty=page.getByRole('textbox',{name:/Số lượng Cua/});await expect(qty).toHaveValue('1');
    await page.getByRole('button',{name:/Tăng số lượng/}).click();await expect(qty).toHaveValue('2');
    await expect(page.getByTestId('pdp-example-total')).toContainText('1.180.000');await expect(page.getByTestId('pdp-example-total')).toContainText('Chỉ xem trước');
    await qty.fill('999');await qty.blur();await expect(qty).toHaveValue(String(expectStock[large]));await expect(page.getByRole('button',{name:/Tăng số lượng/})).toBeDisabled();
    await page.locator('#sample-reviews').scrollIntoViewIfNeeded();await expect(notice).toHaveCount(0);await page.getByTestId('catalog-reference-reviews').getByRole('button',{name:'Thông tin về đánh giá'}).click();await expect(popup).toHaveText('Điểm và đánh giá do CoVie tạo để minh họa, không phải đánh giá của khách đã mua.');await page.evaluate(()=>scrollTo(0,300));await expect(notice).toHaveCount(0);const aside=page.locator('#main-content aside').first();const sh=await header.boundingBox(),ab=await aside.boundingBox();assert.ok(ab.y>=sh.y+sh.height-2,'Sticky buybox must clear header');
    await page.setViewportSize({width:390,height:844});await expect(notice).toHaveCount(0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByRole('heading',{name:'Cua gạch Cà Mau',exact:true}).scrollIntoViewIfNeeded();await expect(notice).toHaveCount(0);await page.getByTestId('mobile-menu-trigger').click();await expect(page.getByTestId('mobile-nav-drawer')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByTestId('mobile-nav-drawer')).toBeHidden();await expect(notice).toHaveCount(0);
    await page.setViewportSize({width:1440,height:900});
    await page.goto(origin+'/categories',{timeout:120000});await expect(notice).toHaveCount(0);await expect(page.locator('#catalog-data-disclosure')).toContainText('dữ liệu mô phỏng');
    await page.goto(origin+'/products/ordinary',{timeout:120000});await expect(page.getByTestId('pdp-example-total')).toHaveCount(0);await expect(page.getByTestId('pdp-add-to-cart')).toBeDisabled();await expect(page.getByTestId('pdp-add-to-cart')).toHaveText('Tạm hết hàng');
    // Zero sellable stock is not evidence of a completed resale transaction.
    await page.goto(origin+'/products/'+resale.id,{timeout:120000});
    const resaleBox=page.getByRole('complementary').filter({has:page.getByRole('heading',{name:resale.name,exact:true})});
    await expect(resaleBox.getByText('Tạm hết hàng',{exact:true})).toHaveCount(2); // badge + CTA
    await expect(resaleBox.getByTestId('pdp-add-to-cart')).toHaveText('Tạm hết hàng');
    await expect(resaleBox.getByTestId('pdp-add-to-cart')).toBeDisabled();
    await expect(resaleBox.getByRole('textbox',{name:'Số lượng '+resale.name})).toBeDisabled();
    await expect(page.getByText(/đã bán/i)).toHaveCount(0);
    await page.goto(origin+'/products/'+real.id,{timeout:120000});await expect(page.getByTestId('pdp-add-to-cart')).toBeEnabled();await expect(page.getByText('Còn 48 tại chi nhánh',{exact:true})).toBeVisible();await expect(page.getByTestId('pdp-rating')).toContainText('3.0/5');await expect(page.getByTestId('pdp-rating')).toContainText('(1 đánh giá)');await expect(page.getByText('Đã mua hàng',{exact:true})).toHaveCount(1);await expect(page.getByTestId('catalog-reference-reviews')).toHaveCount(0);await expect(page.getByRole('heading',{name:'Đánh giá từ người mua',exact:true})).toBeVisible();await expect(notice).toHaveCount(0);
    await page.goto(origin+'/products/'+id,{timeout:120000});await expect(notice).toHaveCount(0);await expect(page.getByTestId('pdp-rating')).toContainText('4,5/5');await expect(page.getByRole('button',{name:'Thông tin về số lượng'})).toBeVisible();await expect(page.getByRole('heading',{name:'Đánh giá',exact:true})).toHaveCount(1);
    assert.deepEqual(writes,[]);assert.deepEqual(await (await fetch(origin+'/api/v1/test-writes')).json(),[]);
    console.log('PASS storefront -> detail, truthful badge, price/quantity/total swap, no checkout writes, ordinary zero-stock preserved');
    await ctx.close();
  }finally{await browser.close()}
}
