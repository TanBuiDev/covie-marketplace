// Run from apps/web-mercur, using a disposable checkout so other dev/build work is unaffected:
// 1. node scripts/qa/home-card-images-fixture.mjs
// 2. Set COVIE_API_INTERNAL_URL=http://127.0.0.1:34742 and run pnpm exec next dev --webpack -H 127.0.0.1 -p 34743.
// 3. node scripts/qa/home-card-images.mjs (pass --baseline to measure a checkout without the optimization).
// COVIE_HOME_VISUAL_DIR optionally captures three rendered cards per viewport for visual comparison.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
const {chromium, expect} = createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const origin = new URL(process.env.COVIE_HOME_FIXTURE_URL || 'http://127.0.0.1:34743').origin;
assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin));
const baseline = process.argv.includes('--baseline');
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser=await chromium.launch({headless:true,executablePath:existsSync(chromium.executablePath())?chromium.executablePath():process.env.CHROME_EXECUTABLE_PATH || (existsSync(chrome)?chrome:undefined)});
try {
  for(const [name,width,height,dpr] of [['phone',390,844,2],['desktop',1440,900,1]]) {
    const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,serviceWorkers:'block',reducedMotion:'reduce'});
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin && r.request().method()==='GET'?r.continue():r.abort());
    await page.goto(origin,{timeout:120000,waitUntil:'domcontentloaded'});
    const main=page.locator('#main-content');
    await expect(main.getByTestId('home-hero')).toBeVisible({timeout:120000});
    const cats=main.locator('section a[href^="/categories/"] img');
    const needs=main.locator('section a[href^="/categories?"] img');
    const products=main.getByTestId('enterprise-product-card').locator('img').first();
    assert.ok(await cats.count()>=3 && await needs.count()===3 && await products.count(), 'Need a populated synthetic Home');
    const targets=main.locator('section a[href^="/categories/"] img, section a[href^="/categories?"] img, [data-testid="enterprise-product-card"] img');
    const count=await targets.count(); assert.equal(count,22);
    for(let i=0;i<count;i++){
      const el=targets.nth(i);
      await el.scrollIntoViewIfNeeded();
      await el.evaluate(img=>img.decode());
      assert.equal(await el.getAttribute('alt'),'');
      if(!baseline) {
        assert.equal(await el.getAttribute('loading'),'lazy');
        assert.ok(await el.evaluate(img=>img.currentSrc.includes('/studio/cards/') && img.naturalWidth>0));
      }
    }
    await page.mouse.move(1,1);
    const shapes=[];
    for(const [key,el] of [['cat',cats.first()],['need',needs.first()],['product',products]]) {
      await el.scrollIntoViewIfNeeded(); const rect=await el.boundingBox(); shapes.push([key,Math.round(rect.width),Math.round(rect.height)]);
      if(process.env.COVIE_HOME_VISUAL_DIR) await el.screenshot({path:path.join(process.env.COVIE_HOME_VISUAL_DIR,`${baseline?'before':'after'}-${name}-${key}.png`), animations:'disabled'});
    }
    const metrics=await targets.evaluateAll(imgs=>{
      const sources=new Set(imgs.map(el=>el.currentSrc));
      const sizes=[...sources].map(src=>Math.max(0,...performance.getEntriesByName(src).map(r=>r.encodedBodySize||0)));
      return {uniqueImages:sources.size,bytes:sizes.reduce((a,b)=>a+b,0),allMeasured:sizes.every(x=>x>0)};
    });
    assert.ok(metrics.allMeasured); assert.deepEqual(errors,[]);
    if(!baseline) assert.ok(metrics.bytes < 1_500_000, 'Unexpected encoded byte cost for the fixed 22-card fixture');
    console.log(JSON.stringify({mode:baseline?'before':'after',viewport:name,count,shapes,...metrics}));
    await ctx.close();
  }
} finally { await browser.close(); }
