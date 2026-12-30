import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);

function tsModule(path, api) {
  const url = new URL('../../src/' + path, import.meta.url);
  const filename = fileURLToPath(url);
  const ts = require('typescript');
  const {outputText}=ts.transpileModule(readFileSync(url,'utf8'),{
    fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  });
  const m=new Module(filename);m.filename=filename;m.paths=Module._nodeModulePaths(fileURLToPath(new URL('.',url)));
  const oldRequire=m.require.bind(m);
  m.require = id => id === './checkout-receipt' ? tsModule('lib/checkout-receipt.ts',api) : id === '@/lib/covie-api' ? {clientApi:api} : id === '@/lib/buyer-address-location' ? tsModule('lib/buyer-address-location.ts',api) : oldRequire(id);
  m._compile(outputText,filename);return m.exports;
}
const owner = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const pending = '00000000-0000-4000-8000-000000000003';
const line = '00000000-0000-4000-8000-000000000004';
const cart = '00000000-0000-4000-8000-000000000005';
const address = '00000000-0000-4000-8000-000000000006';
const revision = () => crypto.randomUUID();
const nextTick = () => new Promise(resolve => setTimeout(resolve,0));

function fakeBrowser(t) {
  const prior = {window:globalThis.window,sessionStorage:globalThis.sessionStorage};
  const tab = new Map();
  globalThis.window=new EventTarget();
  globalThis.sessionStorage={getItem:k=>tab.get(k)??null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k),key:i=>[...tab.keys()][i]??null,get length(){return tab.size;}};
  t.after(()=>{
    for(const [k,v] of Object.entries(prior)) if(v===undefined)delete globalThis[k];else globalThis[k]=v;
  });
  return tab;
}
function fixtureApi() {
  const data = new Map();
  const calls = [];
  let offline=false, delayed;
  function call(path, options={}) {
    calls.push([path,options]);
    if(offline)return Promise.resolve({ok:false,status:0});
    const key=options.headers['X-Checkout-Draft-Owner']+path;
    const current=data.get(key)??{revision:null,draft:null};
    if(!options.method)return Promise.resolve({ok:true,data:current});
    if(options.method==='DELETE') {
      data.delete(key);return Promise.resolve({ok:true,status:204});
    }
    const assign=()=>{
      if(current.revision!==options.body.revision)return {ok:false,status:409};
      const r={revision:revision(),draft:structuredClone(options.body.draft)};
      data.set(key,r);return {ok:true,data:r};
    };
    if(delayed){const hold=delayed;delayed=undefined;return hold.promise.then(assign);}
    return Promise.resolve(assign());
  }
  return {api:call,data,calls,setOffline:x=>{offline=x;},delay:()=>{const p=Promise.withResolvers();delayed=p;return p;}};
}
function sample(note='private fixture note') {
  return {addressId:address,groups:[{cartId:cart,cartItemIds:[line],buyerNote:note,
    voucherCode:'TEST',fulfillmentMethod:'PICKUP',paymentMethod:'COD',checkoutToken:'never-store-token',
    unitPrice:9999,addressText:'never-store-private-street'}],recipientName:'never-store-person'};
}
test('resume serializes only an opaque handle, server choices restore per buyer, and pending receipt survives reload', async t=>{
  const tab=fakeBrowser(t);
  const fake=fixtureApi();const {createCheckoutDraftStore}=tsModule('lib/checkout-draft.ts',fake.api);
  const first=createCheckoutDraftStore(owner,'cart');const stop=first.start();
  await nextTick();assert(first.getSnapshot().ready);
  first.save(sample());assert.equal(await first.flush(),true);assert.equal(first.setPendingKey(pending),true);
  const browserJson=JSON.stringify([...tab]);
  for(const forbidden of ['private fixture note','TEST','never-store','unitPrice',cart,address,line])assert(!browserJson.includes(forbidden));
  const saved= [...fake.data.values()][0].draft;
  assert.equal(saved.groups[0].buyerNote,'private fixture note');
  assert(!JSON.stringify(saved).includes('never-store'));assert(!JSON.stringify(saved).includes('unitPrice'));
  stop();
  const restored=createCheckoutDraftStore(owner,'cart');const stop2=restored.start();
  assert.equal(restored.getSnapshot().pendingKey,pending);
  await nextTick();assert.equal(restored.getSnapshot().draft.groups[0].buyerNote,'private fixture note');
  const different=createCheckoutDraftStore(other,'cart');const stop3=different.start();
  await nextTick();assert.equal(different.getSnapshot().draft,null);assert.equal(different.getSnapshot().pendingKey,null);
  await restored.clear();assert.equal(restored.getSnapshot().pendingKey,null);assert.equal(restored.getSnapshot().draft,null);
  stop2();stop3();
});
test('strict remount, write ordering and offline recovery preserve the newest edit; CAS conflict does not overwrite',async t=>{
  fakeBrowser(t);
  const fake=fixtureApi();const {createCheckoutDraftStore}=tsModule('lib/checkout-draft.ts',fake.api);
  const store=createCheckoutDraftStore(owner,'cart'); const pre=store.start();pre();
  const stop=store.start();await nextTick();assert(store.getSnapshot().ready);
  const blocked=fake.delay();
  store.save(sample('first'));store.save(sample('latest'));blocked.resolve();
  assert.equal(await store.flush(),true);
  assert.equal([...fake.data.values()][0].draft.groups[0].buyerNote,'latest');
  fake.setOffline(true);store.save(sample('offline'));assert.equal(await store.flush(),false);
  assert(store.getSnapshot().persistenceError);assert.equal(store.getSnapshot().draft.groups[0].buyerNote,'offline');
  fake.setOffline(false);window.dispatchEvent(new Event('online'));await nextTick();
  assert.equal([...fake.data.values()][0].draft.groups[0].buyerNote,'offline');
  const key=[...fake.data.keys()][0];fake.data.set(key,{revision:revision(),draft:sample('other-tab')});
  store.save(sample('do-not-clobber'));assert.equal(await store.flush(),false);
  assert(store.getSnapshot().persistenceError);assert.equal(fake.data.get(key).draft.groups[0].buyerNote,'other-tab');
  stop();
});
test('expired persisted draft is explicitly empty, never auto-selects every cart line',async t=>{
  fakeBrowser(t);const fake=fixtureApi();
  const {createCheckoutDraftStore}=tsModule('lib/checkout-draft.ts',fake.api);
  const first=createCheckoutDraftStore(owner,'cart');let stop=first.start();await nextTick();
  first.save(sample());assert.equal(await first.flush(),true);stop();
  fake.data.clear();const restored=createCheckoutDraftStore(owner,'cart');stop=restored.start();await nextTick();
  assert.deepEqual(restored.getSnapshot().draft,{groups:[]});
  assert.match(restored.getSnapshot().persistenceError,/hết hạn/);
  stop();
});
const orderA='00000000-0000-4000-8000-000000000101';
const orderB='00000000-0000-4000-8000-000000000102';
test('confirmed multi-seller receipt retires local draft before slow cleanup and survives reload',async t=>{
  const tab=fakeBrowser(t);const fake=fixtureApi();
  const hold=Promise.withResolvers();
  const api=(path,options={})=>options.method==='DELETE'?hold.promise.then(()=>fake.api(path,options)):fake.api(path,options);
  const {createCheckoutDraftStore,acknowledgeCheckoutReceipt}=tsModule('lib/checkout-draft.ts',api);
  const first=createCheckoutDraftStore(owner,'cart');const stop=first.start();
  await nextTick();first.save(sample());await first.flush();assert(first.setPendingKey(pending));
  const finishing=first.completeReceipt([orderA,orderB]);
  assert.deepEqual(first.getSnapshot().receiptIds,[orderA,orderB]);
  assert.equal(first.getSnapshot().pendingKey,pending);
  assert.equal(first.getSnapshot().draft,null);
  assert.equal(first.setPendingKey(null),false);
  first.save(sample('cannot recreate retired draft'));assert.equal(await first.flush(),false);
  const key=[...tab.keys()][0];const retired=JSON.parse(tab.get(key));assert.deepEqual(retired.receiptIds,[orderA,orderB]);
  assert(!JSON.stringify(retired).includes('never-store'));stop();
  const restored=createCheckoutDraftStore(owner,'cart');let stopRestored=restored.start();
  assert(restored.getSnapshot().ready);assert.deepEqual(restored.getSnapshot().receiptIds,[orderA,orderB]);
  acknowledgeCheckoutReceipt(other,[orderA,orderB]);acknowledgeCheckoutReceipt(owner,[orderA]);
  assert(tab.has(key));stopRestored();
  const otherBuyer=createCheckoutDraftStore(other,'cart');const stopOther=otherBuyer.start();
  assert.equal(otherBuyer.getSnapshot().receiptIds,null);
  acknowledgeCheckoutReceipt(owner,[orderB,orderA]);assert(!tab.has(key));
  const next=createCheckoutDraftStore(owner,'cart');stopRestored=next.start();await nextTick();
  next.save(sample('legitimate next purchase'));await next.flush();const newHandle=tab.get(key);
  hold.resolve();await finishing;
  assert.equal(tab.get(key),newHandle,'late cleanup must not recreate acknowledged receipt');
  assert.equal(next.getSnapshot().receiptIds,null);assert.equal(next.getSnapshot().draft.groups[0].buyerNote,'legitimate next purchase');
  stopOther();stopRestored();
});

test('single receipt with pending draft write and cleanup failure remains recoverable, without late storage rewrite',async t=>{
  const tab=fakeBrowser(t);const fake=fixtureApi();const {createCheckoutDraftStore,acknowledgeCheckoutReceipt}=tsModule('lib/checkout-draft.ts',fake.api);
  const store=createCheckoutDraftStore(owner,'cart');let stop=store.start();await nextTick();
  const delayed=fake.delay();store.save(sample());const writing=store.flush();
  const finishing=store.completeReceipt([orderA]);assert.deepEqual(store.getSnapshot().receiptIds,[orderA]);
  fake.setOffline(true);delayed.resolve();
  await Promise.all([writing,finishing]);stop();
  const restored=createCheckoutDraftStore(owner,'cart');stop=restored.start();
  assert(restored.getSnapshot().ready);assert.deepEqual(restored.getSnapshot().receiptIds,[orderA]);
  acknowledgeCheckoutReceipt(owner,[orderA]);assert.equal(tab.size,0);stop();
});

test('pending key persistence failure cannot publish an unsent attempt',async t=>{
  fakeBrowser(t);const fake=fixtureApi();const {createCheckoutDraftStore}=tsModule('lib/checkout-draft.ts',fake.api);
  const store=createCheckoutDraftStore(owner,'cart');const stop=store.start();await nextTick();
  const write=sessionStorage.setItem;sessionStorage.setItem=()=>{throw new Error('disabled')};
  assert.equal(store.setPendingKey(pending),false);assert.equal(store.getSnapshot().pendingKey,null);
  assert(store.getSnapshot().persistenceError);
  sessionStorage.setItem=write;assert(store.setPendingKey(pending));assert.equal(store.getSnapshot().pendingKey,pending);
  stop();
});

test('receipt paths are exact, bounded and cleanup rejection or delay never blocks routing',async()=>{
  const {validReceiptIds,receiptHref,settleCheckoutFollowups}=tsModule('lib/checkout-receipt.ts');
  assert.equal(receiptHref([orderA]),'/checkout/success/'+orderA);
  assert.equal(receiptHref([orderA,orderB]),'/checkout/success?orders='+encodeURIComponent(orderA+','+orderB));
  assert(!validReceiptIds([orderA,orderA]));assert(!validReceiptIds(['https://invalid.test']));
  assert(!validReceiptIds([]));assert(!validReceiptIds(Array.from({length:21},()=>crypto.randomUUID())));
  assert.equal(receiptHref(['invalid']),'/orders');
  const unresolved=Promise.withResolvers();
  await settleCheckoutFollowups([Promise.reject(new Error('offline')),unresolved.promise],10);
  unresolved.resolve();
  await settleCheckoutFollowups([Promise.reject(new Error('offline')),Promise.resolve()],500);
});

test('address pin coordinates require explicit finite valid values, never a default city viewport',()=>{
 const {parseAddressPoint,validAddressPoint}=tsModule('lib/buyer-address-location.ts');
 for(const [lat,lng] of [['','106.7'],['10.8',' '],['NaN','106.7'],['Infinity','106.7'],['91','106.7'],['10.8','181']])assert.equal(parseAddressPoint(lat,lng),null);
 assert.deepEqual(parseAddressPoint('0','0'),{latitude:0,longitude:0});
 assert.deepEqual(parseAddressPoint('10.8','106.7'),{latitude:10.8,longitude:106.7});
 assert(!validAddressPoint({latitude:'10.8',longitude:106.7}));
});
test('address supplement and legacy labels are not lost; geocoder candidates and links are bounded',()=>{
 const {composeAddressText,addressKind,readAddressSuggestions,safeAddressAttribution}=tsModule('lib/buyer-address-location.ts');
 assert.equal(composeAddressText('  Đường thử nghiệm  ', ' Căn 2 '),'Căn 2, Đường thử nghiệm');
 assert.equal(composeAddressText('Căn 2, Đường thử nghiệm',''),'Căn 2, Đường thử nghiệm');
 assert.equal(addressKind('Nhãn cũ do người dùng đặt'),'Khác');
 assert.equal(addressKind('Nhà riêng'),'Nhà riêng');assert.equal(addressKind('Văn phòng'),'Văn phòng');
 const suggestion={addressText:'Synthetic fixture',latitude:10.8,longitude:106.7};
 assert.deepEqual(readAddressSuggestions([{},null,{...suggestion,latitude:999},suggestion]),[suggestion]);
 assert.equal(readAddressSuggestions(Array(8).fill(suggestion)).length,5);
 assert.equal(safeAddressAttribution({attribution:'Source',attributionUrl:'javascript:alert(1)'}).url,undefined);
 assert.equal(safeAddressAttribution({attribution:'Source',attributionUrl:'https://example.test/source'}).url,'https://example.test/source');
 assert.equal(safeAddressAttribution({attribution:'Source',attributionUrl:'https://user:pass@example.test'}).url,undefined);
});
test('address full PATCH carries real saved fields, not fake phones or preset coordinates',async ()=>{
  let actual;
  const {addressPayload,setDefaultBuyerAddress}=tsModule('components/buyer/BuyerAddressEditor.tsx',async (path,options)=>{
    actual={path,options};return {ok:true};
  });
  const current={id:address,version:12,label:'QA only',addressText:'fixture address',recipientName:null,phone:null,latitude:11.12345,longitude:106.23456,pinSource:'GPS',note:'fixture note',defaultAddress:false};
  const expected={label:'QA only',addressText:'fixture address',recipientName:null,phone:null,latitude:11.12345,longitude:106.23456,pinSource:'GPS',note:'fixture note',defaultAddress:true};
  assert.deepEqual(addressPayload(current,true),expected);
  await setDefaultBuyerAddress(owner,current);
  assert.equal(actual.path,'/me/addresses/'+address);
  assert.deepEqual(actual.options.body,expected);
  assert.equal(actual.options.headers['If-Match'],'"v12"');
  assert.equal(actual.options.headers['X-Address-Owner'],owner);
});
