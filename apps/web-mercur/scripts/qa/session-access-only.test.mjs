import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {readPublicAvailability,publicSlotErrorMessage} from '../../src/lib/public-slot-availability.ts';

const require=createRequire(import.meta.url),ts=require('typescript');
const origin='https://shop.example.test',apiOrigin='http://127.0.0.1:18981';
function load(name,overrides={}){
 const url=new URL('../../src/'+name,import.meta.url),file=fileURLToPath(url),m=new Module(file);
 m.filename=file;m.paths=Module._nodeModulePaths(fileURLToPath(new URL('.',url)));
 const original=m.require.bind(m);
 m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:original(id);
 m._compile(ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
 return m.exports;
}
const {refreshServerSession}=load('lib/auth/ssr-refresh.ts',{
 '@/lib/env/server':{hasExplicitPublicUrl:true,serverEnv:{API_INTERNAL_BASE_URL:apiOrigin,COVIE_PUBLIC_URL:origin}},
 './return-to':load('lib/auth/return-to.ts'),
 './refresh-coordinator':{coordinateRefresh(){throw Error('Access-only path may not rotate a refresh token')}},
 './redis-refresh-store':{createRedisRefreshStore(){throw Error('Access-only path may not use Redis')}},
});
const request=(cookie='',params='client=1&passive=1',site='same-origin')=>new Request(origin+'/api/v1/auth/ssr-refresh?'+params,{headers:{cookie,'sec-fetch-site':site}});
function mockFetch(t,produce){
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,init)=>{calls.push({url,init});return produce(url,init,calls.length)};
 t.after(()=>{globalThis.fetch=original});
 return calls;
}
function assertProbe(calls){
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,apiOrigin+'/api/v1/me');
 assert.equal(calls[0].init.method,undefined);assert.equal(calls[0].init.cache,'no-store');
 assert.match(calls[0].init.headers.cookie,/covie_at=synthetic/);
}

test('ordinary guest and other cookies alone: passive 200, no probe, no cookie deletion',async t=>{
 const calls=mockFetch(t,()=>{throw Error('Unexpected request')});
 for(const cookie of ['', 'theme=dark; locale=vi']){
  const response=await refreshServerSession(request(cookie));
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{refreshed:false,unauthenticated:true});
  assert.deepEqual(response.headers.getSetCookie(),[]);
 }
 assert.equal(calls.length,0);
});
test('access-only active session is probed, not logged out or rotated',async t=>{
 const calls=mockFetch(t,()=>Response.json({id:'synthetic-buyer'}));
 const response=await refreshServerSession(request('covie_at=synthetic-valid; other=untouched'));
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{refreshed:true});
 assert.deepEqual(response.headers.getSetCookie(),[]);assertProbe(calls);
});
test('definitive 401 with no refresh token expires only stale access cookie',async t=>{
 const calls=mockFetch(t,()=>Response.json({error:{code:'AUTH_SESSION_INVALID'}},{status:401}));
 const response=await refreshServerSession(request('covie_at=synthetic-invalid; other=untouched'));
 assert.equal(response.status,401);assert.equal((await response.json()).error.code,'AUTH_REQUIRED');
 const expired=response.headers.getSetCookie();
 assert.equal(expired.length,1);assert.match(expired[0],/^covie_at=; Path=\/; Max-Age=0; HttpOnly; SameSite=Lax; Secure$/);
 assert.doesNotMatch(expired.join(';'),/covie_rt|other|covie_refresh_binding/);
 assertProbe(calls);
});
test('access-only 403, 429 and transient 5xx/network leave cookies intact',async t=>{
 let status=403,offline=false;
 const calls=mockFetch(t,()=>{if(offline)throw Error('network offline');return Response.json({error:{code:'TEMPORARY'}},{status})});
 for(const code of [403,429,502,503]){
  status=code;
  const response=await refreshServerSession(request('covie_at=synthetic-maybe-valid'));
  assert.equal(response.status,code===429?429:503);
  assert.deepEqual(response.headers.getSetCookie(),[]);
 }
 offline=true;const response=await refreshServerSession(request('covie_at=synthetic-maybe-valid'));
 assert.equal(response.status,503);assert.deepEqual(response.headers.getSetCookie(),[]);
 assert.equal(calls.length,5);assert(calls.every(call=>call.url===apiOrigin+'/api/v1/me'));
});
test('access-only SSR preserves safe navigation and rejects cross-origin requests',async t=>{
 let status=200;
 const calls=mockFetch(t,()=>Response.json({},{status}));
 const cross=await refreshServerSession(request('covie_at=synthetic-invalid','client=1','cross-site'));
 assert.equal(cross.status,403);assert.equal(calls.length,0);assert.deepEqual(cross.headers.getSetCookie(),[]);
 const valid=await refreshServerSession(request('covie_at=synthetic-valid','returnTo=%2Fseller'));
 assert.equal(valid.status,303);assert.equal(valid.headers.get('location'),origin+'/seller');assert.deepEqual(valid.headers.getSetCookie(),[]);
 status=401;
 const invalid=await refreshServerSession(request('covie_at=synthetic-invalid','returnTo=%2Fseller'));
 assert.equal(invalid.status,303);assert.equal(invalid.headers.get('location'),origin+'/login?returnTo=%2Fseller');assert.equal(invalid.headers.getSetCookie().length,1);
 assert.equal(calls.length,2);
});
test('explicit public read omits cookies and never refreshes; private reads and mutations retain credentials',async t=>{
 let refreshes=0;
 const {clientApi}=load('lib/covie-api.ts',{
  './catalog-media-policy':{CATALOG_UNAVAILABLE_IMAGE:'/studio/catalog-image-unavailable.svg'},
  '@/lib/auth/client-refresh':{refreshClientSession:async()=>{refreshes++;return false}},
 });
 const calls=mockFetch(t,url=>url==='/api/v1/auth/csrf'?Response.json({token:'fixture'}):Response.json({error:{code:'AUTH_SESSION_INVALID'}},{status:401}));
 const publicResponse=await clientApi('/catalog/locations/fixture/slots?date=2027-01-01',{anonymousRead:true});
 assert.equal(publicResponse.status,401);assert.equal(calls.length,1);assert.equal(calls[0].init.credentials,'omit');assert.equal(refreshes,0);
 await clientApi('/me');assert.equal(calls[1].init.credentials,'include');assert.equal(refreshes,1);
 await clientApi('/me/addresses',{method:'POST',anonymousRead:true,body:{label:'Fixture'}});
 assert.equal(calls[2].url,'/api/v1/auth/csrf');assert.equal(calls[2].init.credentials,'include');
 assert.equal(calls[3].init.credentials,'include');assert.equal(calls[3].init.headers['X-CSRF-Token'],'fixture');
 assert(calls[3].init.headers['Idempotency-Key']);assert.equal(refreshes,2);
});
test('public slots display only valid availability and a Vietnamese failure, never raw auth errors',()=>{
 const base={configured:true,minutes:60,capacity:1,slots:[{start:'2027-01-01T01:00:00Z',end:'2027-01-01T02:00:00Z',remaining:1}]};
 assert.equal(readPublicAvailability(base),base);
 assert.deepEqual(readPublicAvailability({configured:false,minutes:60,capacity:1,slots:[]}),{configured:false,minutes:60,capacity:1,slots:[]});
 for(const malformed of [null,{}, {...base,configured:'false'},{...base,slots:null},{...base,capacity:0},{...base,slots:[{start:'bad',end:'bad',remaining:2}]}])
  assert.equal(readPublicAvailability(malformed),undefined);
 for(const status of [0,401,403,500,503]){
  assert.equal(publicSlotErrorMessage(status),'Chưa thể tải lịch thực hiện. Vui lòng thử lại.');
  assert.doesNotMatch(publicSlotErrorMessage(status),/Authentication|session|AUTH_SESSION/);
 }
 assert.match(publicSlotErrorMessage(429),/nhiều yêu cầu/);
});
