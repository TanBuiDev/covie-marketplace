
// Read-only loopback QA for explicit variant/branch links. The only simulated write is intercepted and rejected.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
const origin='http://127.0.0.1:34372';
const marker='qa-explicit-link-v1';
const user={id:'00000000-0000-4000-8000-000000000001',displayName:'Fixture buyer',roles:['BUYER'],globalRoles:['BUYER']};
const merchant={id:'merchant-fixture',name:'Fixture bakery',slug:'fixture-bakery',description:'',locations:[],contacts:[]};
const money=amount=>({amount,currency:'VND'});
const offer=(id,amount,quantity)=>({locationVariantId:id,available:true,price:money(amount),stockQuantity:quantity});
const variants=[
 {id:'plain',name:'Bánh quế thường',defaultVariant:true,optionValueIds:[],offer:offer('offer-plain',24000,5)},
 {id:'cream',name:'Bánh quế kem',defaultVariant:false,optionValueIds:[],offer:{...offer('offer-cream',30000,0),promotion:{originalPrice:money(30000),promotionalPrice:money(15000),startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+600000).toISOString(),evaluatedAt:new Date().toISOString()}}},
 {id:'special',name:'Bánh quế đặc biệt',defaultVariant:false,optionValueIds:[],offer:offer('offer-special',31000,3)}
];
const product={id:'fixture-pdp',slug:'fixture-pdp',type:'PRODUCT',listingKind:'STANDARD',name:'Bánh quế fixture',description:'Mặt hàng thử nghiệm.',merchant,resolvedLocation:{id:'loc-a',name:'Chi nhánh fixture',addressText:'Fixture address'},media:[],options:[],variants};
if(process.argv.includes('--fixture')){
 createServer((req,res)=>{
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  const url=new URL(req.url,origin),path=url.pathname;
  let body=[];
  if(path==='/api/v1/qa-pdp-link-fixture')body={marker};
  else if(path==='/api/v1/catalog/items/fixture-pdp'){
   const location=url.searchParams.get('locationId');
   if(location==='invalid-branch'){res.statusCode=404;body={error:{code:'RESOURCE_NOT_FOUND'}}}
   else body=product;
  }else if(path==='/api/v1/me')body=user;
  else if(path==='/api/session')body={user,status:'authenticated'};
  else if(path==='/api/v1/auth/csrf')body={token:'synthetic-only'};
  else if(path.endsWith('/reviews'))body={items:[],rating:{reviewCount:0,averageRating:0}};
  else if(path.endsWith('/catalog/deals'))body={enabled:false,offers:[]};
  else if(path.endsWith('/catalog/items/ratings'))body={};
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body));
 }).listen(34371,'127.0.0.1',()=>console.log('Read-only PDP fixture 34371'));
}else{
 assert.deepEqual(await (await fetch(origin+'/api/v1/qa-pdp-link-fixture')).json(),{marker});
 const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
 const executablePath=[process.env.CHROME_EXECUTABLE_PATH,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
 const browser=await chromium.launch({headless:true,executablePath});
 try{
  for(const width of [320,390,1490]){
   const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   try{
    const page=await ctx.newPage();let payloads=[];
    await page.route('**/*',route=>{
     const r=route.request(),u=new URL(r.url());
     if(u.origin!==origin)return route.abort();
     if(u.pathname==='/api/v1/me/carts/items'&&r.method()==='POST'){payloads.push(r.postDataJSON());return route.fulfill({status:422,json:{error:{message:'Synthetic stop; no cart write'}}})}
     if(r.method()!=='GET')return route.abort();
     if(u.pathname==='/api/session')return route.fulfill({json:{user,status:'authenticated'}});
     if(u.pathname==='/api/v1/me')return route.fulfill({json:user});
     if(u.pathname==='/api/v1/auth/csrf')return route.fulfill({json:{token:'synthetic-only'}});
     return route.continue()
    });
    const url=selection=>origin+'/products/fixture-pdp'+selection;
    await page.goto(url('?location=loc-a&variant=cream'),{waitUntil:'domcontentloaded',timeout:120000});
    const notice=page.getByTestId('pdp-explicit-selection-notice'),cta=page.getByTestId('pdp-add-to-cart');
    await expect(notice).toContainText('Bánh quế kem',{timeout:120000});
    await expect(notice).toContainText('Bánh quế thường');
    await expect(page.getByRole('radio',{name:/Bánh quế kem/})).toBeDisabled();
    await expect(page.getByRole('radio',{name:/Bánh quế thường/})).toHaveAttribute('aria-checked','true');
    await expect(page.getByTestId('pdp-active-price')).toContainText('24.000');
    await expect(page.getByTestId('pdp-promo-price')).toHaveCount(0);
    await expect(cta).toBeDisabled();assert.equal(payloads.length,0);
    const metrics=await notice.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,doc:document.documentElement.scrollWidth,view:innerWidth}));
    assert.ok(metrics.scroll<=metrics.width+1,'Notice overflow at '+width);
    if(metrics.doc>metrics.view+1)console.log('Overflow diagnostic',metrics,await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>({tag:el.tagName,cls:String(el.className).slice(0,140),text:(el.textContent||'').trim().slice(0,70),r:el.getBoundingClientRect().right})).slice(0,12)));assert.ok(metrics.doc<=metrics.view+1,'PDP horizontal overflow at '+width);
    await expect(page.getByTestId('header-account-link')).toHaveAttribute('aria-label','Tài khoản cá nhân',{timeout:120000});
    // Choosing the already suggested radio is deliberate confirmation, not implicit switching.
    await page.getByRole('radio',{name:/Bánh quế thường/}).click();
    await expect(notice).toHaveCount(0);await expect(cta).toBeEnabled();await cta.click();
    await expect.poll(()=>payloads.length).toBe(1);assert.deepEqual(payloads[0],{locationVariantId:'offer-plain',quantity:1});
    await page.goto(url('?location=loc-a&variant=special'),{waitUntil:'domcontentloaded',timeout:120000});
    await expect(page.getByRole('radio',{name:/Bánh quế đặc biệt/})).toHaveAttribute('aria-checked','true',{timeout:120000});
    await expect(page.getByTestId('pdp-active-price')).toContainText('31.000');await expect(notice).toHaveCount(0);await expect(cta).toBeEnabled();
    await page.goto(url('?location=loc-a'),{waitUntil:'domcontentloaded',timeout:120000});
    await expect(page.getByRole('radio',{name:/Bánh quế thường/})).toHaveAttribute('aria-checked','true',{timeout:120000});await expect(notice).toHaveCount(0);
    console.log('PASS '+width+'px: stale requested variant, exact available price, manual confirmation, valid and default links');
    if(width===1490){
      await page.goto(url('?location=loc-a&variant=missing'),{waitUntil:'domcontentloaded',timeout:120000});
      await expect(notice).toContainText('Phiên bản trong liên kết',{timeout:120000});await expect(cta).toBeDisabled();
      await page.goto(url('?location=mismatched-branch&variant=plain'),{waitUntil:'domcontentloaded',timeout:120000});
      await expect(notice).toContainText('Không xác minh được chi nhánh',{timeout:120000});await expect(cta).toBeDisabled();
      await page.getByRole('radio',{name:/Bánh quế thường/}).click();await expect(notice).toContainText('Không xác minh được chi nhánh');await expect(cta).toBeDisabled();
      const r=await page.goto(url('?location=invalid-branch&variant=plain'),{waitUntil:'domcontentloaded',timeout:120000});
      assert.ok(r?.ok()||r?.status()===404);await expect(cta).toHaveCount(0);
      assert.equal(payloads.length,1);console.log('PASS missing variant, explicit branch mismatch and invalid branch cannot buy');
    }
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
}
