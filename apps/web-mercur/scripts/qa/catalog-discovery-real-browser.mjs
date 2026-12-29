// Requires a production Next build and the disposable Spring/PostGIS fixture started by
// CatalogDiscoveryBrowserIntegrationTest. Do not use a live DB, account, or shared browser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as pause } from 'node:timers/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
const require = createRequire(import.meta.url);
const { chromium, expect } = createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const port = Number(process.env.COVIE_TEST_API_PORT || 18132);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const api = 'http://127.0.0.1:' + port;
const lease = createServer();
lease.listen(0,'127.0.0.1'); await once(lease,'listening');
const webPort = lease.address().port;
await new Promise(resolve=>lease.close(resolve));
const base = 'http://127.0.0.1:' + webPort;
const server = spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','-H','127.0.0.1','-p',String(webPort)],{
  stdio:'inherit',windowsHide:true,env:{...process.env,COVIE_API_INTERNAL_URL:api,NEXT_TELEMETRY_DISABLED:'1'}
});
const serverClosed = once(server,'close');
async function catalog(query) {
  const s = new URLSearchParams({lat:'10.8012',lng:'106.7145',radiusMeters:'50000',limit:'24',page:'1',...query});
  const r=await fetch(api+'/api/v1/catalog/items?'+s);assert.equal(r.status,200);
  return (await r.json()).page;
}
let browser;
try {
  for(let i=0;i<120;i++) {
    if(server.exitCode!=null)throw Error('Next terminated before listening');
    try {const res=await fetch(base+'/robots.txt');if(res.status<500)break;} catch { /* waiting for listener */ }
    await pause(250);
  }
  browser=await chromium.launch({headless:true,...(process.env.COVIE_PLAYWRIGHT_CHROME?{executablePath:process.env.COVIE_PLAYWRIGHT_CHROME}:{})});
  const newest=await catalog({sort:'NEWEST'});
  assert.equal(newest.totalItems,181);
  assert.equal(new Set(newest.items.map(x=>x.merchant.id)).size,1);
  for(const width of [1490,390,320]) {
    const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
    try {
      const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      const grid=p.getByTestId('catalog-product-grid').getByTestId('enterprise-product-card');
      const readIds=()=>grid.evaluateAll(cards=>cards.map(e=>new URL(e.querySelector('a[href*="/products/"]').href).pathname.split('/').pop()));
      const visit=path=>p.goto(base+path,{waitUntil:'domcontentloaded'});
      await visit('/categories');await expect(grid).toHaveCount(24);
      await p.waitForURL(u=>u.searchParams.has('discoveryAsOf'));
      const anchor=new URL(p.url()).searchParams.get('discoveryAsOf');
      const page1=await catalog({sort:'DISCOVERY',discoveryAsOf:anchor});
      assert.deepEqual(await readIds(),page1.items.map(x=>x.id));
      assert.equal(new Set(page1.items.map(x=>x.merchant.id)).size,3);
      assert(page1.items.some(x=>x.type==='SERVICE')&&page1.items.some(x=>x.listingKind==='RESALE'));
      await expect(p.getByTestId('plp-popular-rail')).toHaveCount(0);
      await p.getByTestId('catalog-pagination').getByRole('link',{name:'Trang sau'}).click();
      await p.waitForURL(u=>u.searchParams.get('page')==='2');
      const page2=await catalog({sort:'DISCOVERY',page:'2',discoveryAsOf:anchor});
      await expect.poll(readIds).toEqual(page2.items.map(x=>x.id));
      assert.equal(new Set([...page1.items,...page2.items].map(x=>x.id)).size,48);
      await p.reload();await expect.poll(readIds).toEqual(page2.items.map(x=>x.id));
      assert.equal(new URL(p.url()).searchParams.get('discoveryAsOf'),anchor);
      if(width===1490) {
        for(const sort of ['NEWEST','PRICE_ASC','PRICE_DESC','DISTANCE']) {
          await visit('/categories?sort='+sort);
          const expected=sort==='NEWEST'?newest:await catalog({sort});
          await expect.poll(readIds).toEqual(expected.items.map(x=>x.id));
          if(sort==='DISTANCE') {
            const meters=expected.items.map(x=>x.resolvedLocation.distanceMeters);assert.deepEqual(meters,meters.toSorted((a,b)=>a-b));
          }
          if(sort.startsWith('PRICE')) {
            const prices=expected.items.map(x=>x.priceFrom.amount);
            assert.deepEqual(prices,prices.toSorted((a,b)=>sort==='PRICE_ASC'?a-b:b-a));
          }
          assert.equal(new URL(p.url()).searchParams.has('discoveryAsOf'),false);
        }
        await visit('/categories?q=Discovery');
        const relevant=await catalog({sort:'RELEVANCE',q:'Discovery'});
        assert.equal(relevant.totalItems,181);
        await expect.poll(readIds).toEqual(relevant.items.map(x=>x.id));
        await visit('/categories?q=totallyabsentneedle');await expect(grid).toHaveCount(0);
        await expect(p.getByTestId('catalog-read-recovery')).toHaveCount(0);
      }
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
      console.log('Actual Next/Spring/PostGIS: '+width+'px, 181 eligible; 3 vs 1 sellers, exact IDs across two pages and reload, zero overflow/errors.');
    } finally {await ctx.close();}
  }
} finally {
  await browser?.close();
  if(server.exitCode===null)server.kill();
  await serverClosed;
}
