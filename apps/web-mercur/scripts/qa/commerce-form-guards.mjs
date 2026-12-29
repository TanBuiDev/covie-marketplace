// Test the real Mercur pages in a local Next instance, never a live store.
// 1. node scripts/qa/commerce-form-guards.mjs --fixture
// 2. In a disposable web-mercur checkout, run Next on 127.0.0.1:34172 with
//    COVIE_API_INTERNAL_URL=http://127.0.0.1:34171 (webpack dev or production).
// 3. node scripts/qa/commerce-form-guards.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
function localPort(raw,fallback){
  const port=Number(raw??fallback);
  assert.ok(Number.isInteger(port)&&port>1023&&port<=65535,'Invalid test-only loopback port');
  return port;
}
const fixturePort=localPort(process.env.COVIE_QA_COMMERCE_FIXTURE_PORT,34171);
const origin='http://127.0.0.1:'+localPort(process.env.COVIE_QA_COMMERCE_WEB_PORT,34172);
const fixtureId = 'commerce-edges-synthetic';
const seller = { id:'shop-a', name:'Fixture shop', slug:'shop-a', currentUserRole:'OWNER', status:'ACTIVE' };
const user = { id:'00000000-0000-4000-8000-000000000001', displayName:'Fixture User', roles:['BUYER'], globalRoles:['BUYER'] };
const inventory = { locationVariantId:'v-a', catalogItemId:'item-a', itemName:'Synthetic rice', variantId:'v', variantName:'Small', locationId:'loc', locationName:'Test', mode:'TRACKED', stockOnHand:7, availableQuantity:7, reservedQuantity:0, version:1 };
const addr = id => ({id, label:id, addressText:'Synthetic address',version:1,latitude:10.8,longitude:106.7,pinSource:'USER_ADJUSTED',defaultAddress:id==='address-a'});
const cart = { id:'cart-a', version:1, cartType:'PRODUCT', merchantName:'Fixture shop', pickupEnabled:true,sellerDeliveryEnabled:true, items:[{id:'line-a', locationVariantId:'v-a', itemName:'Synthetic rice', quantity:1, priceSnapshot:20000}] };
const data = {
  '/api/v1/qa-commerce-fixture':{fixtureId},
  '/api/v1/me':user, '/api/session':{user,status:'authenticated'},
  '/api/v1/me/merchants':[seller], '/api/v1/auth/csrf':{token:'synthetic-only'},
  '/api/v1/me/carts':[cart], '/api/v1/me/addresses':[addr('address-a'),addr('address-b')],
  '/api/v1/merchants/shop-a/inventory':[inventory], '/api/v1/merchants/shop-a/catalog-items':[{id:'item-a',status:'ACTIVE'}],
};
if (process.argv.includes('--fixture')) {
  createServer((req,res)=>{
    const body=data[new URL(req.url,origin).pathname] ?? [];
    res.writeHead(req.method==='GET'?200:405,{'Content-Type':'application/json'});
    res.end(JSON.stringify(req.method==='GET'?body:{}));
  }).listen(fixturePort,'127.0.0.1',()=>console.log('Read-only synthetic fixture ready on '+fixturePort));
} else {
  assert.deepEqual(await (await fetch(origin+'/api/v1/qa-commerce-fixture')).json(),{fixtureId});
  const { chromium,expect }=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
  const executablePath=[process.env.CHROME_EXECUTABLE_PATH,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
  const browser=await chromium.launch({headless:true,executablePath});
  const errors=[];
  const run=async(name,fn)=>{
    const context=await browser.newContext({serviceWorkers:'block'});
    try {
      await context.addCookies([{name:'covie_qa',value:'synthetic-only',url:origin}]);
      const page=await context.newPage();
      await page.route('**/*',route=>{
        const req=route.request(), u=new URL(req.url());
        if(u.origin!==origin || req.method()!=='GET') return route.abort();
        if(u.pathname==='/api/session' || u.pathname.startsWith('/api/v1/')) return route.fulfill({json:data[u.pathname]??[]});
        return route.continue();
      });
      let snapshot={revision:null,draft:null};
      await page.route('**/api/v1/me/checkout-drafts/*',route=>{
        if(route.request().method()==='GET')return route.fulfill({json:snapshot});
        if(route.request().method()==='PUT'){snapshot={revision:'fixture-revision',draft:route.request().postDataJSON().draft};return route.fulfill({json:snapshot})}
        if(route.request().method()==='DELETE')return route.fulfill({status:204});
        return route.abort();
      });
      await fn(page,expect);
      console.log('PASS:',name);
    } catch(e) {
      errors.push(name); console.error('FAIL:',name, e.message);
    } finally { await context.close(); }
  };
  try {
    await run('Blank stock never becomes zero; explicit zero is valid',async(page,expect)=>{
      const writes=[];
      await page.route('**/api/v1/merchants/shop-a/inventory/v-a/set-stock',route=>{
        writes.push(route.request().postDataJSON().stockOnHand);
        return route.fulfill({status:204});
      });
      await page.goto(origin+'/seller/inventory',{waitUntil:'domcontentloaded',timeout:120000});
      const row=page.getByRole('row').filter({has:page.getByText('Synthetic rice',{exact:true})});
      const field=row.getByRole('spinbutton'), save=row.getByRole('button',{name:'Lưu',exact:true});
      await expect(field).toHaveValue('7',{timeout:120000});
      await field.fill('');
      if(await save.isEnabled()) await save.click();
      // A legitimate subsequent submit acts as a positive control for the request monitor.
      await field.fill('0'); await Promise.all([page.waitForResponse(r=>r.url().endsWith('/set-stock')),save.click()]);
      await expect.poll(()=>writes.length).toBeGreaterThan(0);
      assert.deepEqual(writes,[0]);
      await expect(field).toHaveValue('0');
      for(const invalid of ['-1','0.5','9007199254740992']) {
        await field.fill(invalid); await expect(save).toBeDisabled();
      }
    });

    for (const change of ['payment','address','fulfillment','reverted','stale-error']) {
      await run('Discard in-flight quote on '+change+' change',async(page,expect)=>{
        let release;
        const held=new Promise(r=>release=r);
        const requests=[];
        await page.route('**/api/v1/checkouts/preview',async route=>{
          const body=route.request().postDataJSON();requests.push(body);
          const n=requests.length;
          if(n===1){
            await held;
            if(change==='stale-error')return route.fulfill({status:422,json:{message:'Obsolete fixture error'}}).catch(()=>{});
          }
          return route.fulfill({json:{checkoutToken:'fixture-quote-'+n,expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',total:body.fulfillmentMethod==="PICKUP"?20000:22000,knownTotal:body.fulfillmentMethod==="PICKUP"?20000:22000,subtotal:20000,shippingFee:body.fulfillmentMethod==="PICKUP"?0:2000,fulfillmentMethod:body.fulfillmentMethod,items:[{locationVariantId:'v-a',quantity:1,unitPrice:20000,lineTotal:20000}]}}).catch(()=>{});
        });
        await page.goto(origin+'/checkout',{waitUntil:'domcontentloaded',timeout:120000});
        const commit=page.getByTestId('checkout-commit-btn');
        await expect.poll(()=>requests.length,{timeout:120000}).toBe(1);
        await expect(commit).toBeDisabled();
        try {
          if(['payment','reverted','stale-error'].includes(change))await page.getByRole('radio',{name:/Chuyển khoản thỏa thuận/}).click();
          if(change==='reverted'){await expect.poll(()=>requests.length).toBeGreaterThan(1);await page.getByRole('radio',{name:/COD/}).click();}
          if(change==='address'){await page.getByRole('button',{name:'Thay đổi địa chỉ'}).click();await page.getByRole('button',{name:/address-b/}).first().click();}
          if(change==='fulfillment')await page.getByRole('radio',{name:/Tự đến lấy tại cửa hàng/}).click();
          await expect.poll(()=>requests.length).toBeGreaterThan(change==='reverted'?2:1);
        } finally {release();}
        await expect(commit).toBeEnabled();
        await expect(page.getByText('Obsolete fixture error')).toHaveCount(0);
        const key={payment:'paymentMethod',address:'addressId',fulfillment:'fulfillmentMethod'}[change];
        if(key)assert.notEqual(requests.at(-1)[key],requests[0][key]);
        let submitted;
        await page.route('**/api/v1/checkouts/batch/commit',route=>{
          submitted=route.request().postDataJSON();
          return route.fulfill({status:422,json:{message:'Stopped inside synthetic fixture'}});
        });
        await commit.click();await expect.poll(()=>submitted?.groups?.[0]?.checkoutToken).toBe('fixture-quote-'+requests.length);
      });
    }
    await run('Multi-store line selections and negotiated group totals',async(page,expect)=>{
      const a={...cart,merchantName:'Fixture shop A',merchantLocationId:'loc-a',items:[...cart.items,{id:'line-b',locationVariantId:'v-b',itemName:'Excluded line',quantity:1,priceSnapshot:99999,available:true}]};
      const b={...cart,id:'cart-b',merchantName:'Fixture shop B',merchantLocationId:'loc-b',items:[{id:'line-c',locationVariantId:'v-c',itemName:'Second product',quantity:1,priceSnapshot:32000,available:true}]};
      await page.route('**/api/v1/me/carts',route=>route.fulfill({json:[a,b]}));
      await page.route('**/api/v1/catalog/deals**',route=>route.fulfill({json:{enabled:false,offers:[]}}));
      await page.goto(origin+'/cart',{waitUntil:'domcontentloaded',timeout:120000});
      await expect(page.getByRole('checkbox',{name:/Chọn Excluded line/})).toBeChecked();
      await page.getByRole('checkbox',{name:/Chọn Excluded line/}).uncheck();
      await expect(page.getByRole('checkbox',{name:/Chọn tất cả/})).toHaveAttribute('aria-checked','mixed');
      await page.route('**/api/v1/checkouts/preview',async route=>{
        const body=route.request().postDataJSON(),isA=body.source.cartId==='cart-a';
        assert.deepEqual(body.source.cartItemIds,isA?['line-a']:['line-c']);
        return route.fulfill({json:{checkoutToken:isA?'quote-a':'quote-b',expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',subtotal:isA?20000:32000,knownTotal:isA?22000:32000,total:isA?22000:null,shippingFee:isA?2000:null,fulfillmentMethod:body.fulfillmentMethod}});
      });
      await page.getByRole('link',{name:'Mua hàng (2)'}).click();
      await expect(page.locator('[data-checkout-group]')).toHaveCount(2);
      await expect(page.getByText('Excluded line',{exact:true})).toHaveCount(0);
      await expect(page.getByText('1 đơn còn phí cần thỏa thuận.',{exact:false})).toBeVisible();
      await expect(page.getByTestId('checkout-commit-btn')).toBeEnabled();
      assert.equal(await page.locator('[data-checkout-group]').count(),2);
      await page.locator('[data-checkout-group="cart-b"]').getByRole('radio',{name:/Chuyển khoản thỏa thuận/}).click();
      await expect(page.locator('[data-checkout-group="cart-a"]').getByRole('radio',{name:/COD/})).toBeChecked();
    });

    await run('Need quote preserves actual item quantity and source',async(page,expect)=>{
      const need='00000000-0000-4000-8000-000000000031',offer='00000000-0000-4000-8000-000000000032';
      await page.route('**/api/v1/me/need-requests/'+need,route=>route.fulfill({json:{id:need,type:'PRODUCT',requestedQuantity:3}}));
      await page.route('**/api/v1/me/need-requests/'+need+'/responses',route=>route.fulfill({json:[{id:'response-a',merchantId:'shop-a',merchantName:'Quoted seller',merchantLocationId:'loc-1',merchantLocationName:'Branch',version:1,items:[{id:offer,locationVariantId:'quote-variant',catalogItemId:'item-a',catalogItemName:'Quoted rice',currentPrice:{amount:7000,currency:'VND'},available:true,actionable:true}]}]}));
      let body,previews=0;
      await page.route('**/api/v1/checkouts/preview',route=>{body=route.request().postDataJSON();previews++;return route.fulfill({json:{checkoutToken:'need-quote-'+previews,expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',subtotal:21000,knownTotal:21000,total:21000,shippingFee:0,fulfillmentMethod:body.fulfillmentMethod}})});
      await page.goto(origin+'/checkout?needRequestId='+need+'&needResponseItemId='+offer,{waitUntil:'domcontentloaded',timeout:120000});
      await expect(page.getByText('Quoted rice',{exact:true})).toBeVisible({timeout:120000});
      await expect(page.getByTestId('checkout-commit-btn')).toBeEnabled();
      assert.deepEqual(body.source,{type:'NEED_REQUEST',needRequestId:need,needResponseItemId:offer});
      assert.deepEqual(body.items,[{locationVariantId:'quote-variant',quantity:3}]);
      const commits=[];
      await page.route('**/api/v1/checkouts/commit',route=>{commits.push(route.request().postDataJSON());return route.fulfill({status:409,json:{error:{code:'CHECKOUT_CHANGED',message:'Synthetic changed price'}}})});
      await page.getByTestId('checkout-commit-btn').click();
      await expect.poll(()=>commits[0]?.checkoutToken).toBe('need-quote-1');
      await expect.poll(()=>previews).toBeGreaterThan(1);
      await expect(page.getByTestId('checkout-commit-btn')).toBeEnabled();
      assert.equal(commits.length,1,'a new quote must be reviewed and deliberately resubmitted');
    });
    await run('Responsive layout and no false order success',async(page,expect)=>{
      await page.route('**/api/v1/checkouts/preview',route=>route.fulfill({json:{checkoutToken:'layout-quote',expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',subtotal:20000,knownTotal:20000,fulfillmentMethod:'SELLER_DELIVERY'}}));
      for(const w of [320,390,768,1490]){
        await page.setViewportSize({width:w,height:900});
        for(const scheme of ['light','dark']){
          await page.emulateMedia({colorScheme:scheme});
          await page.goto(origin+'/cart',{waitUntil:'domcontentloaded',timeout:120000});
          await expect(page.getByRole('checkbox',{name:/Chọn tất cả/})).toBeVisible({timeout:120000});
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'cart overflows '+w+' '+scheme);
          await page.getByRole('link',{name:'Mua hàng (1)'}).click();
          await expect(page.getByTestId('checkout-commit-btn')).toBeEnabled({timeout:120000});
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'checkout overflows '+w+' '+scheme);
          if(w<1024){
            const position=await page.getByTestId('checkout-commit-btn').evaluate(button=>{
              const aside=button.closest('aside');
              const lastGroup=Array.from(document.querySelectorAll('[data-checkout-group]')).at(-1);
              return {position:getComputedStyle(aside).position,afterGroups:aside.getBoundingClientRect().top>=lastGroup.getBoundingClientRect().bottom-1};
            });
            assert.equal(position.position,'static','summary must not obscure the form on '+w);
            assert.equal(position.afterGroups,true,'summary follows the final shop on '+w);
            const control=page.locator('[data-checkout-group] textarea').first();
            await control.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
            assert.ok(await control.evaluate(el=>{
              const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }),'shop note remains touchable at '+w+' '+scheme);
          }
          await expect(page.getByText('1 đơn còn phí cần thỏa thuận.',{exact:false})).toBeVisible();
        }
      }
      await page.route('**/api/v1/orders/unavailable',route=>route.fulfill({status:404,json:{message:'not found'}}));
      await page.goto(origin+'/checkout/success/unavailable',{waitUntil:'domcontentloaded',timeout:120000});
      await expect(page.getByRole('heading',{name:'Chưa xác minh đủ đơn hàng'})).toBeVisible({timeout:120000});
      await expect(page.getByText('Đặt hàng thành công!',{exact:true})).toHaveCount(0);
    });
    await run('Ambiguous batch response recovered by same key without repeated POST',async(page,expect)=>{
      const a={...cart,merchantName:'Fixture shop A'},b={...cart,id:'cart-b',merchantName:'Fixture shop B',items:[{id:'line-c',locationVariantId:'v-c',itemName:'Second product',quantity:1,priceSnapshot:32000,available:true}]};
      await page.route('**/api/v1/me/carts',route=>route.fulfill({json:[a,b]}));
      await page.route('**/api/v1/checkouts/preview',route=>{const body=route.request().postDataJSON();const a=body.source.cartId==='cart-a';return route.fulfill({json:{checkoutToken:a?'quote-a':'quote-b',expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',subtotal:a?20000:32000,knownTotal:a?20000:32000,total:a?20000:null,shippingFee:a?0:null,fulfillmentMethod:body.fulfillmentMethod}})});
      let key,postCount=0,resultCount=0;
      await page.route('**/api/v1/checkouts/batch/commit',route=>{postCount++;key=route.request().headers()['idempotency-key'];return route.abort()});
      const ids=['order-one','order-two'];
      await page.route('**/api/v1/checkouts/batch/result',route=>{resultCount++;assert.equal(route.request().headers()['idempotency-key'],key);return resultCount===1?route.fulfill({status:202,json:{}}):route.fulfill({json:{orders:ids.map((id,i)=>({id,cartId:i===0?'cart-a':'cart-b'}))}})});
      for(const [i,id] of ids.entries())await page.route('**/api/v1/orders/'+id,route=>route.fulfill({json:{id,orderCode:'CV'+i,type:'PRODUCT',status:'PENDING_CONFIRMATION',merchant:{name:'Shop '+i},pricing:{subtotal:20000,knownTotal:20000,...(i?{shippingFeeType:"NEGOTIATED"}:{totalAmount:20000,shippingFeeType:"FIXED"})},fulfillment:{productMethod:'SELLER_DELIVERY'},paymentMethod:'COD'}}));
      await page.goto(origin+'/checkout',{waitUntil:'domcontentloaded',timeout:120000});
      await expect(page.getByTestId('checkout-commit-btn')).toBeEnabled({timeout:120000});
      await page.getByTestId('checkout-commit-btn').click();
      await expect(page.getByRole('heading',{name:'Đặt hàng thành công!'})).toBeVisible({timeout:120000});
      await expect(page.getByTestId('checkout-success-summary')).toHaveCount(2);
      await expect(page.getByText('Tạm tính chưa gồm phí',{exact:true})).toBeVisible();
      assert.equal(postCount,1);assert.ok(resultCount>=2);
      await page.reload();await expect(page.getByTestId('checkout-success-summary')).toHaveCount(2);
      assert.equal(postCount,1);
    });

    await run('Definitive group rollback requotes same cart and locks address during flush',async(page,expect)=>{
      let previewCount=0,attemptCount=0,resultReads=0,commitBody;
      let release;
      const held=new Promise(r=>release=r);
      let holdNext=false,draftWriting=false,snapshot={revision:null,draft:null};
      await page.route('**/api/v1/me/checkout-drafts/*',async route=>{
        if(route.request().method()==='GET')return route.fulfill({json:snapshot});
        if(route.request().method()==='PUT'){
          if(holdNext){draftWriting=true;holdNext=false;await held;}
          snapshot={revision:'fixture-revision',draft:route.request().postDataJSON().draft};return route.fulfill({json:snapshot});
        }
        return route.fulfill({status:204});
      });
      await page.route('**/api/v1/checkouts/preview',route=>{previewCount++;return route.fulfill({json:{checkoutToken:'revision-'+previewCount,expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',subtotal:20000,knownTotal:20000,total:20000,shippingFee:0,fulfillmentMethod:'SELLER_DELIVERY'}})});
      await page.route('**/api/v1/checkouts/batch/result',route=>{resultReads++;return route.fulfill({status:404,json:{}})});
      await page.route('**/api/v1/checkouts/batch/commit',route=>{attemptCount++;commitBody=route.request().postDataJSON();return route.fulfill({status:409,json:{error:{code:'CHECKOUT_CHANGED',message:'Fixture group price changed',details:{cartId:'cart-a',groupIndex:0}}}})});
      await page.goto(origin+'/checkout',{waitUntil:'domcontentloaded',timeout:120000});
      const submit=page.getByTestId('checkout-commit-btn');
      await expect(submit).toBeEnabled({timeout:120000});
      await page.waitForTimeout(400);
      holdNext=true;
      await page.getByLabel('Ghi chú cho cửa hàng (không bắt buộc)').fill('Fixture note');
      await submit.click();
      try{
        await expect.poll(()=>draftWriting).toBe(true);
        await expect(page.getByRole('button',{name:'Thay đổi địa chỉ'})).toBeDisabled();
        assert.equal(attemptCount,0);
      }finally{release()}
      await expect.poll(()=>attemptCount).toBe(1);
      assert.equal(commitBody.groups[0].buyerNote,'Fixture note');
      await expect(page.locator('[data-checkout-group="cart-a"]').getByRole('alert')).toHaveText('Fixture group price changed');
      await expect.poll(()=>previewCount).toBeGreaterThan(1);
      await expect(submit).toBeEnabled();assert.equal(resultReads,0);
    });
  } finally {await browser.close();}
  if(errors.length) process.exitCode=1;
}
