// Test the real Mercur pages in a local Next instance, never a live store.
// 1. node scripts/qa/commerce-form-guards.mjs --fixture
// 2. In a disposable web-mercur checkout, run Next on 127.0.0.1:34172 with
//    COVIE_API_INTERNAL_URL=http://127.0.0.1:34171 (webpack dev or production).
// 3. node scripts/qa/commerce-form-guards.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const origin = 'http://127.0.0.1:34172';
const fixtureId = 'commerce-edges-synthetic';
const seller = { id:'shop-a', name:'Fixture shop', slug:'shop-a', currentUserRole:'OWNER', status:'ACTIVE' };
const user = { id:'fixture-user', displayName:'Fixture User', roles:['BUYER'], globalRoles:['BUYER'] };
const inventory = { locationVariantId:'v-a', catalogItemId:'item-a', itemName:'Synthetic rice', variantId:'v', variantName:'Small', locationId:'loc', locationName:'Test', mode:'TRACKED', stockOnHand:7, availableQuantity:7, reservedQuantity:0, version:1 };
const addr = id => ({id, label:id, addressText:'Synthetic address'});
const cart = { id:'cart-a', version:1, cartType:'PRODUCT', merchantName:'Fixture shop', items:[{id:'line-a', locationVariantId:'v-a', itemName:'Synthetic rice', quantity:1, priceSnapshot:20000}] };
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
  }).listen(34171,'127.0.0.1',()=>console.log('Read-only synthetic fixture ready on 34171'));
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
    for(const change of ['payment','address','fulfillment','reverted','stale-error']) {
      await run('Discard in-flight quote on '+change+' change',async(page,expect)=>{
        let release;
        const held=new Promise(r=>release=r);
        const requests=[];
        await page.route('**/api/v1/checkouts/preview',async route=>{
          requests.push(route.request().postDataJSON());
          if(requests.length===1){
            await held;
            if(change==='stale-error') return route.fulfill({status:422,json:{message:'Obsolete fixture error'}});
          }
          await route.fulfill({json:{checkoutToken:'fixture-quote-'+requests.length,total:22000,subtotal:20000,shippingFee:2000}});
        });
        await page.goto(origin+'/checkout',{waitUntil:'domcontentloaded',timeout:120000});
        const preview=page.getByTestId('checkout-preview-btn'), commit=page.getByTestId('checkout-commit-btn');
        const addresses=page.locator('select').filter({has:page.locator('option[value="address-b"]')});
        await expect(addresses).toHaveValue('address-a',{timeout:120000});
        await preview.click(); await expect.poll(()=>requests.length).toBe(1);
        try {
          if(['payment','reverted','stale-error'].includes(change)) await page.getByRole('radio',{name:'Chuyển khoản thỏa thuận'}).click();
          if(change==='reverted') await page.getByRole('radio',{name:/COD/}).click();
          if(change==='address') await addresses.selectOption('address-b');
          if(change==='fulfillment') await page.getByRole('radio',{name:'Tự đến lấy tại cửa hàng'}).click();
        } finally {release();}
        await expect(preview).toBeEnabled();
        await expect(commit).toBeDisabled({timeout:2000});
        await expect(page.getByTestId('checkout-preview-summary')).toHaveCount(0);
        await expect(page.getByText('Obsolete fixture error')).toHaveCount(0);
        await preview.click(); await expect(commit).toBeEnabled();
        assert.equal(requests.length,2);
        const key={payment:'paymentMethod',address:'addressId',fulfillment:'fulfillmentMethod'}[change];
        if(key) assert.notEqual(requests[1][key],requests[0][key]);
        let submitted;
        await page.route('**/api/v1/checkouts/commit',route=>{
          submitted=route.request().postDataJSON();
          return route.fulfill({status:422,json:{message:'Stopped inside synthetic fixture'}});
        });
        await commit.click(); await expect.poll(()=>submitted?.checkoutToken).toBe('fixture-quote-2');
      });
    }
  } finally {await browser.close();}
  if(errors.length) process.exitCode=1;
}
