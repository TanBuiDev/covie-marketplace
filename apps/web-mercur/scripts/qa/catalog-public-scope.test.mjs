import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { fileURLToPath } from 'node:url';
const require=createRequire(import.meta.url);
function load(name){
 const u=new URL('../../src/lib/'+name,import.meta.url),f=fileURLToPath(u);
 const ts=require('typescript'),{outputText}=ts.transpileModule(readFileSync(u,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},fileName:f});
 const m=new Module(f);m.filename=f;m.paths=Module._nodeModulePaths(fileURLToPath(new URL('.',u)));m.require=(id)=>{if(id==='server-only')return {};if(id==='next/headers')return {headers:async()=>{throw Error('No request')}};if(id==='./covie-api')return load('covie-api.ts');if(id==='./catalog-read')return load('catalog-read.ts');if(id==='./catalog-media-policy')return load('catalog-media-policy.ts');if(id==='@/lib/auth/client-refresh')return {refreshClientSession:()=>{throw Error('Public discovery cannot refresh auth')}}; return Module.prototype.require.call(m,id)};m._compile(outputText,f);return m.exports;
}
const scope=load('covie-areas.ts'),{fetchCatalogItems,fetchCatalogItemsForCategory}=load('covie-server-api.ts');
test('guest or unknown cookie uses public HCM browse scope, never a false GPS/address',()=>{
 for(const value of [undefined,null,'','unknown-area','all-public-hcm']){
  const area=scope.resolveAreaPreset(value);assert.equal(area.id,'all-public-hcm');assert(scope.isPublicBrowseScope(area));
 }
 assert.equal(scope.PUBLIC_BROWSE_RADIUS_METERS,50000);assert(!scope.COVIE_AREA_PRESETS.some(scope.isPublicBrowseScope));
 const explicit=scope.resolveAreaPreset('vinhomes-grand-park');assert(!scope.isPublicBrowseScope(explicit));assert.equal(explicit.lng,106.8286);
 const outside=scope.resolveAreaPreset('other-out-of-coverage');assert(!outside.inCoverage);assert(scope.areaFallbackNotice(outside));assert.equal(scope.areaFallbackNotice(explicit),null);
});
test('public catalogue GET cursor, temporary-only retry, leaf category and invalid cursor isolation',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});let calls=[],responses=[];
 globalThis.fetch=async (url,opts)=>{calls.push({u:new URL(url),opts});const r=responses.shift();return new Response(JSON.stringify(r.body||{}),{status:r.status})};
 const result={page:{items:[{id:'public-1',name:'Public item',type:'PRODUCT'}],hasMore:true,nextCursor:'opaque-token'}};
 responses=[{status:200,body:result}];let page=await fetchCatalogItems({limit:30,sort:'NEWEST',cursor:'first'});
 assert.equal(page.nextCursor,'opaque-token');assert.equal(page.items.length,1);assert.equal(calls.length,1);assert.equal(calls[0].u.searchParams.get('cursor'),'first');assert.equal(calls[0].u.searchParams.get('radiusMeters'),'50000');assert.equal(calls[0].opts.method,undefined);
 calls=[];responses=[{status:200,body:{page:{items:[],hasMore:false}}}];page=await fetchCatalogItems();assert.equal(page.items.length,0);assert.equal(page.unavailable,false);assert.equal(calls.length,1);
 for(const status of [403,422,429]){calls=[];responses=[{status}];page=await fetchCatalogItems();assert(page.unavailable);assert.equal(calls.length,1)}
 calls=[];responses=[{status:503},{status:200,body:result}];page=await fetchCatalogItems();assert.equal(calls.length,2);assert(!page.unavailable);
 calls=[];responses=[{status:422}];page=await fetchCatalogItems({cursor:'stale'});assert.equal(calls.length,1);assert(page.unavailable);
 calls=[];responses=[{status:200,body:result}];await fetchCatalogItemsForCategory({id:'cat',children:[]},{cursor:'leaf'});assert.equal(calls[0].u.searchParams.get('categoryId'),'cat');assert.equal(calls[0].u.searchParams.get('cursor'),'leaf');
 // Parent matching (including descendants) and its cursor are scoped by the API itself.
 calls=[];responses=[{status:200,body:result}];page=await fetchCatalogItemsForCategory({id:'parent',children:[{id:'child'}]},{cursor:'parent-token'});assert.equal(calls.length,1);assert.equal(calls[0].u.searchParams.get('categoryId'),'parent');assert.equal(calls[0].u.searchParams.get('cursor'),'parent-token');assert.equal(page.items.length,1);
});

test('technology rail links to the real root once and preserves all twelve legacy cards',()=>{
 const {getHomeCategoryTiles,resolveCategoryImage}=load('covie-api.ts');
 const category=(slug)=>({id:slug,slug,name:slug,catalogType:'PRODUCT',children:[]});
 const leaves=['mon-nau-chin-an-lien','banh-ngot-trang-mieng','rau-cu-qua-huu-co','gao-ngu-coc-sach','trai-cay-dac-san','tra-sua-ca-phe-pha-san','nuoc-ep-sinh-to-tuoi','tra-bup-ca-phe-hat','cham-soc-nha-cua-giat-xa','do-dung-nha-bep-tien-ich','quan-ao-nam-nu','giay-dep-phu-kien'];
 const previous={...category('fixture-root'),children:[...leaves.map(category),category('do-an-tuoi-song-so-che'),category('rau-cu-qua-huu-co')]};
 const technology={...category('cong-nghe'),children:['linh-kien-may-tinh','may-tinh-laptop','luu-tru','man-hinh','thiet-bi-ngoai-vi','thiet-bi-mang'].map(category)};
 assert.deepEqual(getHomeCategoryTiles([previous]).map(c=>c.slug),leaves);
 for(const roots of [[previous,technology],[technology,previous]]) {
   const tiles=getHomeCategoryTiles(roots).map(c=>c.slug);
   assert.deepEqual(tiles,[...leaves.slice(0,2),'cong-nghe',...leaves.slice(2)]);
 }
 assert.deepEqual(getHomeCategoryTiles([technology]).map(c=>c.slug),['cong-nghe']);
 const images=[technology,...technology.children].map(c=>resolveCategoryImage(c.slug,c.catalogType));
 const expectedNames=['technology','components','laptops','storage','displays','peripherals','network'];
 assert.deepEqual(images,expectedNames.map(n=>'/studio/cat-tech-'+n+'.webp'));
 const {homeCardImageProps}=load('home-card-images.ts');
 const thumb=homeCardImageProps(images[0],'216px');
 assert.equal(thumb.src,'/studio/cards/cat-tech-technology-480.webp');
 assert.equal(thumb.srcSet,'/studio/cards/cat-tech-technology-240.webp 240w, /studio/cards/cat-tech-technology-480.webp 480w');
 const urls=[...images,...thumb.srcSet.split(', ').map(part=>part.split(' ')[0])];
 assert.equal(new Set(images).size,7);
 for(const src of urls) {
   const file=readFileSync(new URL('../../public'+src,import.meta.url));
   assert.equal(file.toString('ascii',0,4),'RIFF');
   assert.equal(file.toString('ascii',8,12),'WEBP');
   assert.ok(file.length <= 128*1024, 'Technology category thumbnail must stay within 128 KiB');
 }
});


test('numbered API requests the entire category subtree once and reads the authoritative bounds', async t => {
 const original=globalThis.fetch; t.after(()=>{globalThis.fetch=original}); const calls=[];
 const result={page:{items:[{id:'last',name:'Last item',type:'PRODUCT'}],hasMore:false,pageNumber:3,pageSize:24,totalItems:49,totalPages:3}};
 let body=result; globalThis.fetch=async url=>{calls.push(new URL(url));return Response.json(body)};
 const page=await fetchCatalogItemsForCategory({id:'parent',children:[{id:'child'}]}, {q:'màn hình',listingKind:'RESALE',sort:'PRICE_ASC',page:3,limit:24,cursor:'stale'});
 assert.equal(calls.length,1);
 const sp=calls[0].searchParams;
 for(const [k,v] of Object.entries({categoryId:'parent',q:'màn hình',listingKind:'RESALE',sort:'PRICE_ASC',page:'3',limit:'24'})) assert.equal(sp.get(k),v);
 assert.equal(sp.has('cursor'),false); assert.deepEqual(page.pagination,{pageNumber:3,pageSize:24,totalItems:49,totalPages:3});
 assert.equal(page.unavailable,false);assert.deepEqual(page.items,[{id:'last',name:'Last item',type:'PRODUCT'}]);
 for(const invalid of [{items:[],hasMore:true},{...result.page,pageNumber:4},{...result.page,totalPages:20}]) {
   body={page:invalid};const missing=await fetchCatalogItems({page:2,limit:24});assert(missing.unavailable);assert.equal(missing.pagination,undefined);assert.deepEqual(missing.items,[]);
 }
 body={page:{items:[],pageNumber:1,pageSize:24,totalItems:0,totalPages:0}};
 assert.equal((await fetchCatalogItems({page:1,limit:24})).unavailable,false);
});

test('pagination windows, boundary URLs and canonical redirects',()=>{
 const {CATALOG_PAGE_SIZE,catalogPageTokens,catalogPageHref,needsCatalogRedirect,requestedCatalogPage}=load('catalog-pagination.ts');
 assert.equal(CATALOG_PAGE_SIZE,24);
 for(const [current,total,expected] of [[1,0,[]],[1,1,[1]],[2,3,[1,2,3]],[1,99,[1,2,3,4,5,'right',99]],[5,99,[1,'left',4,5,6,'right',99]],[99,99,[1,'left',95,96,97,98,99]]]) assert.deepEqual(catalogPageTokens(current,total),expected);
 for(let total=1;total<=120;total++)for(let current=1;current<=total;current++){
   const tokens=catalogPageTokens(current,total),nums=tokens.filter(n=>typeof n==='number');
   assert(tokens.length<=7);assert.equal(nums[0],1);assert.equal(nums.at(-1),total);assert(nums.includes(current));assert.deepEqual(nums,[...new Set(nums)].sort((a,b)=>a-b));
 }
 for(const raw of [undefined,'0','-2','2.7','08','NaN','1e3','3x'])assert.equal(requestedCatalogPage(raw),1);
 assert.equal(requestedCatalogPage('2'),2);
 const href=catalogPageHref('/categories/test',{q:'Màn hình',sort:'NEWEST',cursor:'old',page:'9',tag:['a','b']},2);
 const u=new URL(href,'http://localhost');assert.equal(u.searchParams.get('q'),'Màn hình');assert.equal(u.searchParams.get('sort'),'NEWEST');assert.equal(u.searchParams.get('page'),'2');assert(!u.searchParams.has('cursor'));assert.deepEqual(u.searchParams.getAll('tag'),['a','b']);
 assert.equal(catalogPageHref('/categories','cursor=old&page=8',1),'/categories');
 for(const [params,page,result] of [[{},1,false],[{page:'2'},2,false],[{cursor:'old'},1,true],[{page:'999'},3,true],[{page:'1'},1,true],[{page:['2','3']},2,true]]) assert.equal(needsCatalogRedirect(params,page),result);
});

test('browse mode honors explicit ordering, query intent and selected geographic scope',()=>{
 const {resolveCatalogSort:sort,isDiscoveryAnchor}=load('covie-api.ts');
 for(const m of ['NEWEST','PRICE_ASC','PRICE_DESC','DISTANCE']){
  assert.equal(sort(m,undefined,true),m);assert.equal(sort(m,'máy in',true),m);
 }
 assert.equal(sort(undefined,undefined,true),'DISCOVERY');assert.equal(sort(undefined,undefined,false),'DISTANCE');
 assert.equal(sort('DISCOVERY',undefined,false),'DISCOVERY');assert.equal(sort(undefined,'máy in',true),'RELEVANCE');
 assert.equal(sort('DISCOVERY','máy in',true),'RELEVANCE');assert.equal(sort('nonsense','máy in',true),'RELEVANCE');
 assert(isDiscoveryAnchor('2026-12-29T07:11:22.123456Z'));for(const bad of [null,'latest','2026-99-45','123456','today'])assert(!isDiscoveryAnchor(bad));
});

test('only discovery requests preserve the exact database anchor; do not silently serve an unanchored page',async t=>{
 const old=globalThis.fetch;t.after(()=>{globalThis.fetch=old});const stamp='2026-12-29T07:11:22.123456Z';
 const qs=[];let anchor=stamp;
 globalThis.fetch=async url=>{qs.push(new URL(url).searchParams);return new Response(JSON.stringify({page:{items:[],pageSize:24,pageNumber:1,totalItems:0,totalPages:0,discoveryAsOf:anchor}}))};
 const opts={sort:'DISCOVERY',page:1};let res=await fetchCatalogItems(opts);
 assert.equal(res.pagination.discoveryAsOf,stamp);assert(!qs.at(-1).has('discoveryAsOf'));assert.equal(qs.at(-1).get('sort'),'DISCOVERY');
 res=await fetchCatalogItems({...opts,discoveryAsOf:stamp});assert.equal(qs.at(-1).get('discoveryAsOf'),stamp);assert(!qs.at(-1).has('cursor'));
 await fetchCatalogItems({...opts,sort:'PRICE_ASC',discoveryAsOf:stamp});assert(!qs.at(-1).has('discoveryAsOf'));
 for(const bad of [undefined,null,'bogus']){anchor=bad;res=await fetchCatalogItems(opts);assert(res.unavailable);assert.equal(res.failure.kind,'malformed');}
});

test('PDP uses only factual SHOP/RELATED groups even with a legacy suggestions API',async t=>{
 const old=globalThis.fetch;t.after(()=>{globalThis.fetch=old});
 const fixture=[['self','RELATED'],['x','PAIR'],['a','SHOP'],['a','RELATED'],['b','RELATED'],['b','RELATED'],['c','SHOP'],['d','SHOP'],['e','SHOP'],['f','SHOP']];
 globalThis.fetch=async()=>new Response(JSON.stringify(fixture.map(([id,reason])=>({id,name:id,reason}))));
 assert.deepEqual((await load('covie-server-api.ts').fetchSuggestions('self')).map(x=>x.id),['a','b','c','d','e']);
});
