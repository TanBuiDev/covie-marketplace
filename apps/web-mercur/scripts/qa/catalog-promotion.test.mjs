import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { fileURLToPath } from 'node:url';
const require=createRequire(import.meta.url),ts=require('typescript');
const url=new URL('../../src/lib/catalog-promotion.ts',import.meta.url),path=fileURLToPath(url);
const m=new Module(path);m.filename=path;m._compile(ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,path);
const {validatePromotion,catalogProductHref}=m.exports;
const money=(amount,currency='VND')=>({amount,currency});
const quote={originalPrice:money(60000),promotionalPrice:money(45000),startsAt:'2026-12-28T01:00:00Z',endsAt:'2026-12-28T02:00:00Z',evaluatedAt:'2026-12-28T01:00:00Z'};
test('valid same-variant quote uses server price, half-open period',()=>{
 const v=validatePromotion(quote,money(60000));assert.equal(v.saving,15000);assert.equal(v.percent,25);
 assert.equal(validatePromotion({...quote,evaluatedAt:quote.endsAt},money(60000)),null);
 assert.equal(validatePromotion({...quote,evaluatedAt:'2026-12-28T00:59:59Z'},money(60000)),null);
});
test('missing, invalid, different variant base or currency never gets sale badge',()=>{
 for(const bad of [null,{}, {...quote,originalPrice:money(61000)}, {...quote,originalPrice:money(60000,'USD')},{...quote,promotionalPrice:money(45000,'USD')},{...quote,promotionalPrice:money(-1)},{...quote,promotionalPrice:money(0)},{...quote,promotionalPrice:money(60000)}, {...quote,promotionalPrice:money(65000)},{...quote,promotionalPrice:money(45000.5)},{...quote,startsAt:'invalid'}]) assert.equal(validatePromotion(bad,money(60000)),null);
 assert.equal(validatePromotion(quote,money(50000)),null);
 assert.equal(validatePromotion(quote,money(60000,'USD')),null);
 assert.equal(validatePromotion(quote,undefined),null);
});
test('exact sale product link with selected same-price variant and location',()=>{
 const href=catalogProductHref('unsafe/id','my location','v#1'),u=new URL(href,'http://localhost');
 assert.equal(u.pathname,'/products/unsafe%2Fid');assert.equal(u.searchParams.get('location'),'my location');assert.equal(u.searchParams.get('variant'),'v#1');
 assert.equal(catalogProductHref('normal'),'/products/normal');
 assert.equal(catalogProductHref('normal','loc',null),'/products/normal');
 assert.equal(catalogProductHref('normal',null,'variant'),'/products/normal');
});

test('shopping history, watch and favorites use the same exact branch/variant URL with legacy fallback',()=>{
 const src=new URL('../../src/',import.meta.url);
 for(const [path,expected,count] of [
  ['components/buyer/shopping.tsx','catalogProductHref(c.id, c.locationId, c.variantId)',1],
  ['components/buyer/shopping-alerts.tsx','catalogProductHref(r.id, r.locationId, r.variantId)',1],
  ['app/(storefront)/account/favorites/page.tsx','catalogProductHref(item.itemId, item.locationId, item.variantId)',2]
 ]){
  const source=readFileSync(new URL(path,src),'utf8');
  assert.equal(source.split(expected).length-1,count);
 }
 const favorites=readFileSync(new URL('app/(storefront)/account/favorites/page.tsx',src),'utf8');
 assert.match(favorites,/item.primaryImageUrl \|\| CATALOG_UNAVAILABLE_IMAGE/);
 assert.match(favorites,/!item.available \? \(item.itemType === 'SERVICE'/);
});
