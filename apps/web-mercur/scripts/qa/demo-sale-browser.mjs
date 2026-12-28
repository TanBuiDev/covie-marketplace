// Browser regression against real local Next storefront/seller with read-only fixture.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {berry,cinnamon,bVariant,cVariant,cream} from './demo-sale-fixture.mjs';
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const base='http://127.0.0.1:35017';
const chrome=process.env.COVIE_PLAYWRIGHT_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const localDate=v=>new Date(v+7*3600000).toISOString().slice(0,16);
const browser=await chromium.launch({headless:true,executablePath:chrome});
async function context(merchantId){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 await ctx.addCookies([{name:'qa_session',value:'fixture-no-auth',url:base},{name:'covie_seller_merchant_id',value:merchantId,url:base}]);
 const page=await ctx.newPage(),writes=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.origin!==base)return r.abort();
  if(req.method()!=='GET'){
   if(['/api/v1/merchants/qa-demo/deals','/api/v1/merchants/qa-demo/promotion-drafts','/api/v1/me/carts/items'].includes(url.pathname)&&req.method()==='POST'){
    writes.push({path:url.pathname,body:req.postDataJSON()});return r.fulfill({json:{id:'fixture-only'}});
   }
   return r.fulfill({status:405,json:{message:'read-only QA fixture'}});
  }
  return r.continue();
 });
 return {ctx,page,writes,errors};
}
try{
 const {ctx,page,writes,errors}=await context('qa-demo');
 await page.goto(base+'/seller/promotions',{waitUntil:'domcontentloaded',timeout:180000});
 await expect(page.getByTestId('demo-sale-policy')).toBeVisible({timeout:60000});
 await expect(page.getByTestId('demo-draft-policy')).toBeVisible();
 const kind=page.getByTestId('deal-kind-select');await expect(kind).toBeDisabled();await expect(kind).toHaveValue('SALE');assert.deepEqual(await kind.locator('option').evaluateAll(es=>es.map(e=>e.value)),['SALE']);
 const form=page.getByTestId('demo-sale-policy').locator('..').locator('form');
 const draft=form.locator('select').first(),launch=page.getByTestId('seller-deal-launch');
 assert.deepEqual(await draft.locator('option').evaluateAll(es=>es.map(e=>e.value)),['','good']);
 await draft.selectOption('good');await expect(launch).toBeDisabled();
 const radios=form.getByRole('radio');await expect(radios).toHaveCount(2);await radios.first().check();await radios.nth(1).check();await expect(radios.first()).not.toBeChecked();await expect(radios.nth(1)).toBeChecked();
 const end=form.locator('input[type=datetime-local]').last();await end.fill(localDate(Date.now()+15*86400000));await expect(launch).toBeDisabled();
 await end.fill(localDate(Date.now()-60000));await expect(launch).toBeDisabled();
 const valid=localDate(Date.now()+86400000);await end.fill(valid);await expect(launch).toBeEnabled();
 await launch.click();await expect.poll(()=>writes.length).toBe(1);
 assert.deepEqual(writes[0],{path:'/api/v1/merchants/qa-demo/deals',body:{draftId:'good',version:1,kind:'SALE',startsAt:null,endsAt:new Date(valid+':00+07:00').toISOString(),minQuantity:1,itemIds:[cinnamon]}});
 const draftForm=page.getByTestId('seller-promo-draft-form'),save=page.getByTestId('seller-promo-save-btn');
 await expect(draftForm.locator('#promo-type')).toBeDisabled();await expect(draftForm.locator('#promo-type')).toHaveValue('PERCENT');
 await expect(draftForm.locator('#promo-min')).toBeDisabled();await expect(draftForm.locator('#promo-min')).toHaveValue('0');
 await expect(draftForm.locator('#promo-val')).toHaveValue('');await expect(save).toBeDisabled();
 await draftForm.locator('#promo-code').fill('DEMO-QA');await draftForm.locator('#promo-title').fill('DEMO fixture');
 await draftForm.locator('#promo-val').fill('31');await expect(save).toBeDisabled();await draftForm.locator('#promo-val').fill('15');await expect(save).toBeEnabled();
 await save.click();await expect.poll(()=>writes.length).toBe(2);
 assert.deepEqual(writes[1],{path:'/api/v1/merchants/qa-demo/promotion-drafts',body:{code:'DEMO-QA',title:'DEMO fixture',discountType:'PERCENT',discountValue:15,minOrderVnd:0}});
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS real seller demo UI: one allowed item, force SALE, no invalid drafts, date/percentage boundaries, exact intercepted launch/draft payloads');
 const ordinary=await context('qa-ordinary');
 await ordinary.page.goto(base+'/seller/promotions',{waitUntil:'domcontentloaded',timeout:120000});
 await expect(ordinary.page.getByTestId('deal-kind-select')).toBeEnabled({timeout:60000});await expect(ordinary.page.getByTestId('deal-kind-select')).toHaveValue('VOUCHER');
 assert.equal(await ordinary.page.getByTestId('deal-kind-select').locator('option').count(),6);await expect(ordinary.page.locator('#promo-type')).toBeEnabled();await expect(ordinary.page.locator('#promo-min')).toHaveValue('100000');
 await ordinary.ctx.close();console.log('PASS ordinary seller keeps all six campaign kinds and normal draft editor');
 const shop=await context('qa-demo');
 const p=shop.page;
 await p.goto(base+'/categories?q=zero',{waitUntil:'domcontentloaded'});await expect(p.getByTestId('enterprise-product-card')).toHaveCount(2);await expect(p.getByTestId('promo-ribbon')).toHaveCount(0);
 for(const [id,variant] of [[berry,bVariant],[cinnamon,cVariant]]){
  await p.goto(base+'/products/'+id+'?location=zero&variant='+variant,{waitUntil:'domcontentloaded'});await expect(p.getByTestId('pdp-add-to-cart')).toBeDisabled();await expect(p.getByTestId('pdp-example-stock')).toHaveCount(0);await expect(p.getByTestId('pdp-promo-price')).toHaveCount(0);
 }
 await p.goto(base+'/categories?q=live',{waitUntil:'domcontentloaded'});await expect(p.getByTestId('promo-ribbon')).toHaveCount(2);
 for(const [index,id,variant,price] of [[0,berry,bVariant,'48.000'],[1,cinnamon,cVariant,'28.000']]){
  await p.goto(base+'/categories?q=live',{waitUntil:'domcontentloaded'});
  const c=p.getByTestId('enterprise-product-card').nth(index);await expect(c.locator('a[data-testid=card-view-product]')).toHaveAttribute('href','/products/'+id+'?location=active&variant='+variant);
  await c.getByTestId('card-view-product').click();await expect(p.getByTestId('pdp-promo-price')).toContainText(price);
  await expect(p.getByTestId('pdp-add-to-cart')).toBeEnabled();await expect(p.getByText('Còn 7 tại chi nhánh',{exact:true})).toBeVisible();
  await expect(p.getByTestId('pdp-example-stock')).toHaveCount(0);
  if(id===cinnamon) await expect(p.getByRole('radio',{name:/Thêm kem phô mai/})).toBeDisabled();
  await p.waitForLoadState('networkidle',{timeout:30000});await p.getByTestId('pdp-add-to-cart').click();await expect.poll(()=>shop.writes.length,{timeout:15000}).toBe(index+1);
  assert.deepEqual(shop.writes[index],{path:'/api/v1/me/carts/items',body:{locationVariantId:'offer-'+variant,quantity:1}});
 }
 await shop.ctx.close();console.log('PASS both converted exact IDs real stock0 unavailable, stock7 sale visible, exact variant cart payload, cream disabled (no fake stock fallback)');
}finally{await browser.close()}
