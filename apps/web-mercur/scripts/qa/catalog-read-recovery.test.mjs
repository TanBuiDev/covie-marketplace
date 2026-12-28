import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { fileURLToPath } from 'node:url';
const req=createRequire(import.meta.url), ts=req('typescript');
let edgeHeaders=null;
function load(name){
  const url=new URL('../../src/lib/'+name+'.ts',import.meta.url),file=fileURLToPath(url);
  const m=new Module(file);m.filename=file;m.paths=Module._nodeModulePaths(fileURLToPath(new URL('.',url)));
  m.require=(id)=>{
    if(id==='server-only')return {};
    if(id==='next/headers')return {headers:async()=>{if(!edgeHeaders)throw new Error('request unavailable');return edgeHeaders;}};
    if(id==='@/lib/auth/client-refresh')return {refreshClientSession:()=>{throw new Error('no auth refresh')}};
    if(id.startsWith('./'))return load(id.slice(2));
    return Module.prototype.require.call(m,id);
  };
  m._compile(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
  return m.exports;
}
const {fetchPublicRead,retryAfterAt}=load('catalog-read');
const {trustedEdgeIp,fetchCatalogItems,fetchCategoryTree,fetchRatingsForItems,fetchLocationAreas}=load('covie-server-api');
const {isDealFeed}=load('deals');
const reply=(status,headers={})=>new Response(JSON.stringify({ok:true}),{status,headers});
test('retry-after parses nonnegative delta or HTTP date, rejects invalid',()=>{
  const now=Date.parse('2026-12-29T00:00:00Z');
  assert.equal(retryAfterAt('2',now),now+2000);
  assert.equal(retryAfterAt(new Date(now+8000).toUTCString(),now),now+8000);
  assert.equal(retryAfterAt('bogus',now),undefined);
  assert.equal(retryAfterAt(null,now),undefined);
});
test('one bounded transient retry; never immediately retries long or absent Retry-After',async()=>{
  let n=0, begin=Date.now();
  const recover=await fetchPublicRead(async()=>++n===1?reply(429,{'Retry-After':'1'}):reply(200),true);
  assert(recover.ok);assert.equal(n,2);assert(Date.now()-begin>=1000);
  for(const value of [undefined,'15','bogus']){
    n=0;const persistent=await fetchPublicRead(async()=>{n++;return reply(429,value===undefined?{}:{'Retry-After':value});},true);
    assert.equal(n,1);assert(!persistent.ok);assert.equal(persistent.failure.kind,'rate-limit');assert(persistent.failure.retryAt>=Date.now());
  }
  n=0;const server=await fetchPublicRead(async()=>{n++;return reply(503)},true);
  assert(!server.ok);assert.equal(n,2);
  n=0;const malformed=await fetchPublicRead(async()=>{n++;return new Response('bad',{status:200})},true);
  assert.equal(n,1);assert.equal(malformed.failure.kind,'malformed');
  n=0;const denied=await fetchPublicRead(async()=>{n++;return reply(403)},true);
  assert.equal(n,1);assert(!denied.ok);
});
test('strict opt-in single literal edge forwarding only, no private headers or cross-request data',async t=>{
  const original=globalThis.fetch,old=process.env.COVIE_TRUST_EDGE_FORWARDED_IP;
  t.after(()=>{globalThis.fetch=original;if(old===undefined)delete process.env.COVIE_TRUST_EDGE_FORWARDED_IP;else process.env.COVIE_TRUST_EDGE_FORWARDED_IP=old});
  const calls=[];globalThis.fetch=async (url,opts)=>{calls.push({url,opts});return Response.json({page:{items:[],hasMore:false,pageNumber:1,pageSize:24,totalItems:0,totalPages:0}})};
  for(const value of ['203.0.113.8','2001:db8::a','::ffff:192.0.2.1'])assert.equal(trustedEdgeIp(value,true),value);
  for(const value of ['1.2.3.4, 5.6.7.8','1.2.3.4:443','[::1]','fe80::1%4','garbage','1.2.3.999','1.2.3.4 5.6.7.8',''])assert.equal(trustedEdgeIp(value,true),undefined);
  edgeHeaders=new Headers({'x-forwarded-for':'203.0.113.8','authorization':'Bearer fake','cookie':'test=fake','forwarded':'for=10.0.0.1','x-real-ip':'1.2.3.4'});
  delete process.env.COVIE_TRUST_EDGE_FORWARDED_IP;
  await fetchCatalogItems({page:1});assert.deepEqual(calls.at(-1).opts.headers,{Accept:'application/json'});
  process.env.COVIE_TRUST_EDGE_FORWARDED_IP='true';
  await fetchCatalogItems({page:1});assert.deepEqual(calls.at(-1).opts.headers,{Accept:'application/json','X-Forwarded-For':'203.0.113.8'});assert.equal(calls.at(-1).opts.cache,'no-store');
  edgeHeaders=new Headers({'x-forwarded-for':'2001:db8::2'});await fetchCatalogItems({page:1});assert.equal(calls.at(-1).opts.headers['X-Forwarded-For'],'2001:db8::2');
  for(const value of ['203.0.113.8, 203.0.113.9','[::1]','garbage']){
    edgeHeaders=new Headers({'x-forwarded-for':value});await fetchCatalogItems({page:1});assert.deepEqual(calls.at(-1).opts.headers,{Accept:'application/json'});
  }
  edgeHeaders=null;await fetchCatalogItems({page:1});assert.deepEqual(calls.at(-1).opts.headers,{Accept:'application/json'});
});
test('single taxonomy/browse calls, bounded ratings batch no N+1 fallback or fabricated zero',async t=>{
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});let calls=[];
  globalThis.fetch=async(url)=>{const u=new URL(url);calls.push(u);if(u.pathname.endsWith('/categories/tree'))return Response.json([{id:'cat',slug:'root',name:'Root',catalogType:'PRODUCT',children:[]}]);if(u.pathname.endsWith('/location-areas/browse'))return Response.json([{id:'area'}]);if(u.pathname.endsWith('/ratings'))return Response.json(Object.fromEntries(u.searchParams.get('itemIds').split(',').filter(id=>id!=='hidden').map(id=>[id,{reviewCount:0,averageRating:0}])));throw new Error('unexpected endpoint')};
  assert((await fetchCategoryTree()).ok);assert.equal((await fetchLocationAreas()).length,1);
  const ids=[...Array.from({length:100},(_,i)=>'id-'+i),'hidden','id-0'];
  const ratings=await fetchRatingsForItems(ids);
  assert.equal(Object.keys(ratings).length,100);assert(!Object.hasOwn(ratings,'hidden'));assert.equal(calls.length,5);
  assert(calls.filter(u=>u.pathname.endsWith('/ratings')).every(u=>u.searchParams.get('itemIds').split(',').length<=50));
  calls=[];globalThis.fetch=async url=>{calls.push(url);return reply(429)};
  assert.deepEqual(await fetchRatingsForItems(ids),{});assert.equal(calls.length,1);
});
test('category tree accepts PRODUCT, SERVICE and BOTH roots and leaves, rejects unknown type',async t=>{
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});
  const types=['PRODUCT','SERVICE','BOTH'];
  const tree=types.map(type=>({id:'root-'+type,slug:'root-'+type,name:'Root '+type,catalogType:type,children:types.map(child=>({id:type+'-'+child,slug:type+'-'+child,name:child,catalogType:child}))}));
  globalThis.fetch=async()=>Response.json(tree);
  const result=await fetchCategoryTree();assert(result.ok);assert.deepEqual(result.data,tree);
  globalThis.fetch=async()=>Response.json([{...tree[0],children:[{...tree[0].children[0],catalogType:'INVALID'}]}]);
  const invalid=await fetchCategoryTree();assert(!invalid.ok);assert.equal(invalid.failure.kind,'malformed');
});
test('deal feed invalid shape is not a disabled or empty feed',()=>{
  for(const value of [null,{}, {enabled:true}, {enabled:true,offers:[null]}, {enabled:true,offers:[{deal:{},products:{}}]}])assert.equal(isDealFeed(value),false);
  assert(isDealFeed({enabled:true,offers:[]}));assert(isDealFeed({enabled:false,offers:[]}));
});
