import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const source = fileURLToPath(new URL('../../src/lib/deals.ts', import.meta.url));
const ts = require('typescript');
const {outputText} = ts.transpileModule(readFileSync(source, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const m = new Module(source);
m.filename=source;
m.require=id=>id==='./covie-api'?{formatVnd:String}:Module.prototype.require.call(m,id);
m._compile(outputText,source);
const {activeOffers, matchesOfferSearch, selectPromotedProducts} = m.exports;
const now = Date.parse('2026-12-28T10:00:00Z');
const startsAt = '2026-12-28T09:00:00Z';
const endsAt = '2026-12-28T11:00:00Z';
const evaluatedAt = '2026-12-28T10:00:00Z';
const money = amount=>({amount,currency:'VND'});
const product = (id,price=80) => ({
 id,type:'PRODUCT',listingKind:'STANDARD',name:'Rau củ theo mùa',slug:id,
 priceFrom:money(100),variantId:'variant-'+id,variantName:'Gói 1kg',locationId:'branch',
 promotion:{originalPrice:money(100),promotionalPrice:money(price),startsAt,endsAt,evaluatedAt}
});
const offer=(kind,cards,id=kind)=>({deal:{id,kind,code:'MA',title:'Chương trình',merchantId:'m',merchantName:'Cửa hàng',state:'ACTIVE',minimum:0,minQuantity:1,itemIds:[],startsAt,endsAt},products:{},productCards:cards});
test('accent-insensitive search and real backend prices, deduplicated per product',()=>{
 assert(matchesOfferSearch('rau cu',['Rau củ theo mùa']));
 assert(matchesOfferSearch('goi 1kg',['Gói 1kg']));
 assert(matchesOfferSearch('do',['Đồ']));
 const a = product('a'), b=product('b');
 const selected=selectPromotedProducts([offer('SALE',[a,b]),offer('SALE',[product('a',70)],'two')],'SALE','goi',now);
 assert.equal(selected.length,2);
 assert.equal(selected[0].promotion.promotionalPrice.amount,70);
 assert.equal(selected[0].variantId,'variant-a');
 assert.equal(selected[0].merchant.id,'m');
 assert.deepEqual(selectPromotedProducts([offer('SALE',[a])],'ALL','không phù hợp',now),[]);
});
test('never turn conditional, expired, malformed or missing-price campaigns into discount claims',()=>{
 const a =product('a');
 assert.deepEqual(selectPromotedProducts([offer('SALE',[{...a,inStock:false}])],'ALL','',now),[]);
 const bad=[{...a,promotion:undefined},{...a,type:'SERVICE'},{...a,variantId:''},{...a,locationId:''},{...a,priceFrom:money(99)},
 {...a,promotion:{...a.promotion,promotionalPrice:money(0)}},{...a,promotion:{...a.promotion,promotionalPrice:money(100)}},
 {...a,promotion:{...a.promotion,promotionalPrice:{amount:80,currency:'USD'}}},{...a,promotion:{...a.promotion,endsAt:evaluatedAt}},
 {...a,promotion:{...a.promotion,startsAt:endsAt}},{...a,promotion:{...a.promotion,evaluatedAt:undefined}}];
 for(const x of bad) assert.deepEqual(selectPromotedProducts([offer('SALE',[x])],'ALL','',now),[]);
 for(const kind of ['VOUCHER','COMBO','BULK','SHIPPING','RETURNING']){
  assert.deepEqual(selectPromotedProducts([offer(kind,[a])],'ALL','',now),[]);
  assert.deepEqual(selectPromotedProducts([offer('SALE',[a])],kind,'',now),[]);
 }
 assert.deepEqual(selectPromotedProducts([offer('SALE',[a])],'ALL','',undefined),[]);
});
test('disabled feed remains empty and promotions disappear precisely at end; legacy feed preserves conditions',()=>{
 const a=offer('SALE',[product('a')]);
 assert.deepEqual(activeOffers({enabled:false,offers:[a]},now),[]);
 assert.deepEqual(activeOffers({enabled:true,offers:[a]},Date.parse(endsAt)),[]);
 assert.deepEqual(activeOffers({enabled:true,offers:[a]},Date.parse(startsAt)),[a]);
 assert.deepEqual(activeOffers({enabled:true,offers:[a]},undefined),[a]);
 assert.deepEqual(activeOffers({enabled:true,offers:[{...a,deal:{...a.deal,state:'STOPPED'}}]},undefined),[]);
 assert.deepEqual(selectPromotedProducts([{...a,deal:{...a.deal,minQuantity:2}}],'ALL','',now),[]);
});
