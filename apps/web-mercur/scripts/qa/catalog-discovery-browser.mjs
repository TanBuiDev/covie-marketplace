// FE contract test only. Exercise a built Next app against a deterministic, read-only
// loopback fixture. No login, production hosts, interaction metrics, or writes.
// Build/start Next with COVIE_API_INTERNAL_URL=http://127.0.0.1:39176 and port 39177.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const base=process.env.COVIE_TEST_STOREFRONT||'http://127.0.0.1:39177';
assert.equal(new URL(base).hostname,'127.0.0.1');
const apiPort=Number(process.env.COVIE_TEST_API_PORT||39176);
const cats=['hardware','fruit','services','resale'].map((s,i)=>({id:s,name:['Công nghệ','Nông sản','Dịch vụ','Thanh lý'][i],slug:s,catalogType:i===2?'SERVICE':'PRODUCT',children:[]}));
const products=Array.from({length:60},(_,i)=>{
  const k=i<36?0:1+(i-36)%3, cat=cats[k];
  return {id:'p'+i,slug:'p'+i,name:cat.name+' '+i,categoryId:cat.id,type:k===2?'SERVICE':'PRODUCT',listingKind:k===3?'RESALE':'STANDARD',
    primaryImage:{url:'/studio/cat-home-care.jpg'},merchant:{id:'s'+k,slug:'s'+k,name:'Store '+k},priceFrom:{amount:10000+(59-i)*100,currency:'VND'}};
});
const panels=cats.map(c=>products.filter(p=>p.categoryId===c.id));
const order=[];for(let i=0;i<36;i++) for(const panel of panels) if(panel[i])order.push(panel[i]);
const events=[];let anchors=0,retry=0;
const api=createServer((req,res)=>{
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname,s=u.searchParams;
  let data={};
  if(p.endsWith('/categories/tree'))data=cats;
  if(p.endsWith('/location-areas/browse'))data=[];
  if(p.endsWith('/catalog/items/ratings'))data=Object.fromEntries((s.get('itemIds')||'').split(',').filter(Boolean).map(id=>[id,{averageRating:0,reviewCount:0}]));
  if(p.endsWith('/catalog/items')){
    events.push(Object.fromEntries(s));const q=s.get('q'),mode=s.get('sort');
    if(q==='retry'&&retry++===0){res.writeHead(503);return res.end();}
    if(q==='unavailable'){res.writeHead(429,{'Retry-After':'10'});return res.end();}
    const a=mode==='DISCOVERY'?(s.get('discoveryAsOf')||new Date(1800000000000+(anchors++)*1000).toISOString()):null;
    let selected=(mode==='DISCOVERY'?order:mode==='PRICE_ASC'?products.toReversed():products).filter(row=>
      (!q||q==='retry'||row.name.includes(q))&&(!s.has('categoryId')||s.get('categoryId')===row.categoryId)&&
      (!s.has('type')||row.type===s.get('type'))&&(!s.has('listingKind')||row.listingKind===s.get('listingKind')));
    const size=Number(s.get('limit')),totalItems=selected.length,totalPages=Math.ceil(totalItems/size),pageNumber=Math.max(1,Math.min(totalPages,Number(s.get('page')||1)));
    data={page:{items:selected.slice((pageNumber-1)*size,pageNumber*size),pageNumber,pageSize:size,totalItems,totalPages,discoveryAsOf:a,hasMore:pageNumber<totalPages}};
  }else if(p.endsWith('/catalog/items/p0/suggestions')){
    data=[{...products[1],reason:'PAIR'},{...products[2],reason:'SHOP'},{...products[3],reason:'RELATED'},{...products[2],reason:'RELATED'}];
  }else if(p.endsWith('/catalog/items/p0')){
    data={...products[0],variants:[],media:[],categoryId:'hardware',attributes:[],tags:[],locationOffers:[],allowedActions:[],description:'Test fixture'};
  }else if(p.endsWith('/reviews'))data={items:[],rating:{averageRating:0,reviewCount:0}};
  else if(p.endsWith('/session')||p.endsWith('/me'))res.statusCode=401;
  res.setHeader('content-type','application/json');res.end(JSON.stringify(data));
});
await new Promise((resolve,reject)=>api.once('error',reject).listen(apiPort,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.COVIE_PLAYWRIGHT_CHROME?{executablePath:process.env.COVIE_PLAYWRIGHT_CHROME}:{})});
 for(const width of [1490,390]){
  const ctx=await browser.newContext({viewport:{width,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
  const pg=await ctx.newPage(),errors=[];pg.on('pageerror',e=>errors.push(e.message));
  await pg.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const cards=pg.getByTestId('catalog-product-grid').getByTestId('enterprise-product-card');
  const ids=()=>cards.evaluateAll(els=>els.map(e=>new URL(e.querySelector('a[href*="/products/"]').href).pathname.split('/').pop()));
  const sort=pg.getByTestId('plp-sort-btn'),nav=pg.getByTestId('catalog-pagination');
  const visit=path=>pg.goto(base+path,{waitUntil:'domcontentloaded'});
  await visit('/categories');await expect(cards).toHaveCount(24);await expect(sort).toContainText('Khám phá');
  await expect(pg.getByTestId('plp-explore-categories').getByRole('link')).toHaveCount(4);
  await expect(pg.getByTestId('plp-popular-rail')).toHaveCount(0);assert.deepEqual(await ids(),order.slice(0,24).map(x=>x.id));
  await pg.waitForURL(u=>u.searchParams.has('discoveryAsOf'));const stamp=new URL(pg.url()).searchParams.get('discoveryAsOf');
  assert.equal(new URL(await nav.getByRole('link',{name:'Trang sau'}).getAttribute('href'),base).searchParams.get('discoveryAsOf'),stamp);
  await nav.getByRole('link',{name:'Trang sau'}).click();await expect(nav.locator('[aria-current]')).toHaveText('2');
  assert.equal(events.at(-1).discoveryAsOf,stamp);assert.deepEqual(await ids(),order.slice(24,48).map(x=>x.id));await pg.reload();
  await expect(cards).toHaveCount(24);assert.deepEqual(await ids(),order.slice(24,48).map(x=>x.id));
  for(const [label,key,expectIds] of [['Mới nhất','NEWEST',products],['Giá niêm yết: thấp đến cao','PRICE_ASC',products.toReversed()],['Giá niêm yết: cao đến thấp','PRICE_DESC',products]]){
    await sort.click();await pg.getByRole('option',{name:label,exact:true}).click();
    await pg.waitForURL(u=>u.searchParams.get('sort')===key);await expect(sort).toContainText(label);
    assert.deepEqual(await ids(),expectIds.slice(0,24).map(x=>x.id));assert(!events.at(-1).discoveryAsOf);assert.equal(events.at(-1).page,'1');
  }
  await visit('/categories?q='+encodeURIComponent('Nông sản'));await expect(sort).toContainText('Phù hợp nhất');
  await expect(cards).toHaveCount(8);assert.equal(events.at(-1).sort,'RELEVANCE');await sort.click();
  await expect(pg.getByRole('option',{name:'Khám phá'})).toHaveCount(0);await pg.keyboard.press('Escape');
  await visit('/categories/fruit');await expect(cards).toHaveCount(8);assert.equal(events.at(-1).categoryId,'fruit');await expect(sort).toContainText('Khám phá');
  await visit('/categories?type=PRODUCT&listingKind=STANDARD');await expect(pg.locator('h1')).toHaveText('Sản phẩm');await expect(cards).toHaveCount(24);
  await pg.waitForURL(u=>u.searchParams.has('discoveryAsOf'));let prior=new URL(pg.url()).searchParams.get('discoveryAsOf');
  await pg.getByRole('button',{name:'Bỏ bộ lọc Hàng mới / Chuẩn'}).click();
  await pg.waitForURL(u=>!u.searchParams.has('listingKind')&&u.searchParams.has('discoveryAsOf')&&u.searchParams.get('discoveryAsOf')!==prior);
  assert.equal(events.at(-1).type,'PRODUCT');assert(!events.at(-1).discoveryAsOf);
  if(width===1490){
    await visit('/categories?q=retry');await expect(cards).toHaveCount(24);assert.equal(retry,2);
    await visit('/categories?q=unavailable');await expect(pg.getByTestId('catalog-read-recovery').getByTestId('catalog-retry')).toBeVisible();
    await visit('/products/p0');await expect(pg.getByTestId('pdp-same-shop-section')).toBeVisible();
    await expect(pg.getByRole('heading',{name:'Thường mua cùng'})).toHaveCount(0);
    await expect(pg.getByTestId('enterprise-product-card')).toHaveCount(2);
    await visit('/');await expect(pg.getByTestId('enterprise-product-card').first()).toBeVisible();
    assert.equal(events.at(-1).sort,'DISCOVERY');assert.equal(events.at(-1).limit,'12');assert.equal(events.at(-1).page,'1');
  }
  assert(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  await ctx.close();console.log('PASS '+width+': scope, four-category navigation, no duplicate shelf, exact grid, anchor/reload, strict sorts, relevance and reset');
 }
}finally{await browser?.close();api.closeAllConnections();await new Promise(r=>api.close(r));}
