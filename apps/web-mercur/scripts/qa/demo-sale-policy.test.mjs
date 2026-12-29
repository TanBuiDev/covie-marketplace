import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const req=createRequire(import.meta.url),ts=req('typescript');
const u=new URL('../../src/lib/demo-sale-policy.ts',import.meta.url),p=fileURLToPath(u),m=new Module(p);
m._compile(ts.transpileModule(readFileSync(u,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);
const {isDemoSaleDraft,demoSaleWindowValid,visibleDemoItems,dealDateIso}=m.exports;
const draft={code:'DEMO-ONE',title:'DEMO sale',discountType:'PERCENT',discountValue:15,minOrderVnd:0};
test('demo draft constraints, exact server limits',()=>{
 assert(isDemoSaleDraft(draft));
 for(const patch of [{code:'GENERIC'},{title:'Voucher'},{discountType:'FIXED_VND'},{discountValue:0},{discountValue:31},{discountValue:1.5},{minOrderVnd:1}])assert(!isDemoSaleDraft({...draft,...patch}));
 for(const discountValue of [1,30])assert(isDemoSaleDraft({...draft,discountValue}));
});
test('demo window in ICT, half-open and bounded',()=>{
 const now=Date.parse('2026-12-28T12:00:00Z');
 assert.equal(dealDateIso('2026-12-28T19:00'),'2026-12-28T12:00:00.000Z');assert.equal(dealDateIso('2026-02-30T19:00'),null);
 assert(demoSaleWindowValid('','2027-01-11T19:00',now));
 for(const [s,e] of [['','2026-12-28T19:00'],['','2027-01-11T19:01'],['2026-12-10T00:00','2026-12-28T20:00'],['2026-12-29T00:00','2026-12-28T20:00'],['bad','2026-12-28T20:00'],['','bad']])assert(!demoSaleWindowValid(s,e,now));
});
test('server allowlist and active listing required',()=>{
 const items=[{id:'ok',listingStatus:'ACTIVE'},{id:'no',listingStatus:'ACTIVE'},{id:'inactive',listingStatus:'DRAFT'}];
 assert.deepEqual(visibleDemoItems(items,['ok','inactive']),[items[0]]);assert.deepEqual(visibleDemoItems(items,undefined),[]);
});
test('buyer cards and detail are independent of demo seller allowlist',()=>{
 const card=readFileSync(new URL('../../src/components/enterprise/EnterpriseProductCard.tsx',import.meta.url),'utf8');
 const detail=readFileSync(new URL('../../src/components/enterprise/ProductDetailClient.tsx',import.meta.url),'utf8');
 for(const src of [card,detail])assert.doesNotMatch(src,/catalog-example|isShowcaseStockItem|Chỉ xem trước/);
});
