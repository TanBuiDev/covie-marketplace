// Isolated UI layout test. Requires the independently reviewed real-photo
// manifest/bytes, never fetches live CoVie or any external source, and never
// populates the production provenance dictionary. Synthetic IDs are for QA.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = fileURLToPath(new URL('../..', import.meta.url));
const photoDir = process.env.COVIE_PROVENANCE_QA_PHOTO_DIR;
const playwrightPackage = process.env.COVIE_PROVENANCE_QA_PLAYWRIGHT_PACKAGE;
assert(photoDir && path.isAbsolute(photoDir) && statSync(photoDir).isDirectory());
assert(playwrightPackage && path.isAbsolute(playwrightPackage));
const { chromium } = createRequire(playwrightPackage)('@playwright/test');

function load(relative, overrides = {}) {
  const file = path.join(root, 'src', relative);
  const localRequire = createRequire(file);
  const m = { exports: {} };
  const js = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  new Function('require','module','exports',js)(
    name => Object.hasOwn(overrides,name) ? overrides[name] : localRequire(name),m,m.exports,
  );
  return m.exports;
}

const audited = JSON.parse(readFileSync(path.join(photoDir,'reviewed-real-photo-upload-manifest.json'),'utf8'));
const pick = suffix => {
  const match = audited.entries.filter(e => e.suffix === suffix);
  assert.equal(match.length,1);
  const entry=match[0];
  assert.equal(entry.cameraPhotoVerified,true);assert.equal(entry.commercialReuseVerified,true);
  assert.equal(path.basename(entry.file),entry.file);
  const bytes=readFileSync(path.join(photoDir,entry.file));
  assert.equal(bytes.length,entry.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256);
  return {entry,bytes};
};
const illustrated=pick(666), control=pick(665);
const actualManifestMode=process.argv.includes('--actual-manifest');
const registry=JSON.parse(readFileSync(path.join(root,'src','lib','covie','catalog-illustration-provenance.json'),'utf8'));
const matched=Object.entries(registry).filter(([,entry])=>entry.imageSha256===illustrated.entry.sha256);
if(actualManifestMode){
  assert.equal(Object.keys(registry).length,7);
  assert.equal(matched.length,1);
  assert.equal(matched[0][1].creator,illustrated.entry.creator);
  assert.equal(matched[0][1].sourceUrl,illustrated.entry.sourceUrl);
  assert.equal(matched[0][1].licenseUrl,illustrated.entry.licenseUrl);
}
const photoId=actualManifestMode?matched[0][0]:'11111111-1111-4111-8111-111111111111';
const controlId='22222222-2222-4222-8222-222222222222';
const itemId='33333333-3333-4333-8333-333333333333';
const src='/api/v1/catalog/items/'+itemId+'/images/'+photoId;
const ordinary='/api/v1/catalog/items/'+itemId+'/images/'+controlId;
const credit={creator:illustrated.entry.creator,sourceUrl:illustrated.entry.sourceUrl,
  license:illustrated.entry.license,licenseUrl:illustrated.entry.licenseUrl,
  modifications:illustrated.entry.changes,imageSha256:illustrated.entry.sha256};
const {createCatalogIllustrationLookup,catalogIllustrationForImage}=load('lib/catalog-illustration-provenance.ts');
const lookup=actualManifestMode?catalogIllustrationForImage:createCatalogIllustrationLookup({[photoId]:credit});
const lib=load('lib/catalog-media-policy.ts');
const {CatalogMediaImage}=load('components/commerce/CatalogMediaImage.tsx',{
  '@/lib/home-card-images':load('lib/home-card-images.ts'),
  '@/lib/catalog-media-policy':lib,
  '@/lib/catalog-illustration-provenance':{catalogIllustrationForImage:lookup},
  '@/lib/use-catalog-image-origin':load('lib/use-catalog-image-origin.ts'),
});
const {CatalogIllustrationCredit}=load('components/commerce/CatalogIllustrationCredit.tsx');
const node=React.createElement;
const card=(id,source)=>node('article',{id,className:'overflow-hidden rounded-[20px] border'},
  node('div',{className:'covie-catalog-media-frame covie-catalog-media-card relative aspect-[4/3] w-full overflow-hidden'},
    node(CatalogMediaImage,{src:source,surface:'card',alt:'Layout test photograph',className:'h-full w-full'})));
const markup=renderToStaticMarkup(node('main',{className:'mx-auto w-full max-w-[1480px] px-4 py-4'},
  node('section',{className:'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'},card('illustrated',src),card('ordinary',ordinary)),
  node('section',{className:'mt-4 max-w-[700px]'},
    node('button',{type:'button',id:'gallery',className:'covie-catalog-media-frame relative block aspect-[4/3] w-full overflow-hidden rounded-[22px]'},
      node(CatalogMediaImage,{src,surface:'gallery',alt:'Layout test photograph',className:'h-full w-full'})),
    node(CatalogIllustrationCredit,{provenance:credit}),
    node('div',{id:'thumbnail',className:'mt-4 flex items-center gap-3'},
      node(CatalogMediaImage,{src,surface:'thumbnail',alt:'',className:'h-10 w-12 shrink-0 rounded-lg'}),
      node('span',null,'Thumbnail adjacent text')))));
const chunks=path.join(root,'.next','static','chunks');
const css=readdirSync(chunks).filter(n=>n.endsWith('.css')).map(n=>readFileSync(path.join(chunks,n),'utf8')).join('\n');
assert(css.includes('covie-catalog-illustration-label'));
const html='<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body>'+markup+'</body></html>';

const browser=await chromium.launch({headless:true,...(process.env.COVIE_QA_CHROME?{executablePath:process.env.COVIE_QA_CHROME}:{})});
try{
  for(const width of [320,390,1490]){
    const c=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    let external=0;
    await c.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin!=='http://127.0.0.1:34591'){external++;return route.abort();}
      if(u.pathname==='/qa')return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
      if(u.pathname===src)return route.fulfill({status:200,contentType:'image/webp',body:illustrated.bytes});
      if(u.pathname===ordinary)return route.fulfill({status:200,contentType:'image/webp',body:control.bytes});
      return route.abort();
    });
    const page=await c.newPage();
    await page.goto('http://127.0.0.1:34591/qa');
    await page.evaluate(()=>document.querySelectorAll('img').forEach(img=>img.loading='eager'));
    await page.waitForFunction(()=>[...document.images].every(img=>img.complete&&img.naturalWidth>0));
    const metrics=await page.evaluate(()=>{
      const photos=[...document.querySelectorAll('[data-media-illustration="true"]')];
      const labels=[...document.querySelectorAll('.covie-catalog-illustration-label')];
      return {photos:photos.length,labels:labels.length,scrollWidth:document.documentElement.scrollWidth,
        width:document.documentElement.clientWidth,ordinary:document.querySelectorAll('#ordinary .covie-catalog-illustration-label').length,
        contained:photos.every(img=>getComputedStyle(img).objectFit==='contain'),
        labelBounds:labels.every(label=>{
          const b=label.getBoundingClientRect(),p=label.parentElement.getBoundingClientRect();
          return b.width>10&&b.height>0&&b.left>=p.left-1&&b.right<=p.right+1&&b.top>=p.top-1&&b.bottom<=p.bottom+1;
        }),
        actualPixels:photos.map(img=>[img.naturalWidth,img.naturalHeight]),
        links:[...document.querySelectorAll('[data-testid="catalog-illustration-credit"] a')].map(a=>a.href),
      };
    });
    assert.equal(external,0);assert.equal(metrics.photos,3);assert.equal(metrics.labels,3);
    assert.equal(metrics.ordinary,0);assert(metrics.contained);assert(metrics.labelBounds);
    assert.equal(metrics.scrollWidth,metrics.width);
    assert(metrics.actualPixels.every(d=>d[0]===illustrated.entry.width&&d[1]===illustrated.entry.height));
    assert(metrics.links.includes(credit.sourceUrl));assert(metrics.links.includes(credit.licenseUrl));
    console.log('PASS '+width+'px '+JSON.stringify(metrics));
    await c.close();
  }
}finally{await browser.close();}
