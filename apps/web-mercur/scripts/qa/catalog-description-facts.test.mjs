import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire, Module } from 'node:module';

const require = createRequire(import.meta.url);
const src = new URL('../../src/', import.meta.url);
function tsModule(path) {
  const url = new URL(path, src);
  const file = fileURLToPath(url);
  const ts = require('typescript');
  const {outputText} = ts.transpileModule(readFileSync(url,'utf8'), {
    fileName:file, compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
      esModuleInterop:true,target:ts.ScriptTarget.ES2022}
  });
  const m = new Module(file); m.filename=file;
  m.paths=Module._nodeModulePaths(fileURLToPath(new URL('.',url)));
  m._compile(outputText,file); return m.exports;
}
const loadJson = n => JSON.parse(readFileSync(new URL('lib/covie/'+n, src),'utf8'));
const specs=loadJson('catalog-specifications.vi.json').items;
const alt=loadJson('catalog-description-supplements.vi.json').items;
const {getCatalogDescriptionFacts}=tsModule('lib/covie/catalog-description-facts.ts');
const {CatalogDescriptionDetails}=tsModule('components/enterprise/CatalogDescriptionDetails.tsx');
const render = x => require('react-dom/server').renderToStaticMarkup(require('react').createElement(CatalogDescriptionDetails,{facts:x}));
const input = (s,description) => ({id:s.id,name:s.name,type:s.itemType,merchant:{id:s.merchantId},description});
test('61 allowlisted identities; each has original structured facts, not invented inventory or reviews',()=>{
  const all=specs.concat(alt);assert.equal(all.length,61);assert.equal(new Set(all.map(i=>i.id)).size,61);
  assert.equal(all.filter(i=>i.itemType==='PRODUCT').length,59);assert.equal(all.filter(i=>i.itemType==='SERVICE').length,2);
  assert.equal(all.reduce((n,i)=>n+i.specifications.length,0),160);
  for(const i of all){assert.ok(i.specifications.length>=2);assert.equal(new Set(i.specifications.map(s=>s.label)).size,i.specifications.length);
    for(const f of i.specifications) { assert.ok(f.label && f.value);assert.deepEqual(Object.keys(f).sort(),['label','value']); }
  }
});
test('seller crab description unlocks exact weight grades, rendering product facts not seller verification',()=>{
  const crab=specs.find(i=>i.name==='Cua gạch Cà Mau');
  const body='Cua gạch Cà Mau bán theo ký, có hai cỡ để chọn theo cách lên món. Cỡ vừa khoảng 3 con/kg, tiện chia phần khi hấp; cỡ lớn khoảng 1–2 con/kg nếu thích con to hơn. Số con là ước tính theo cân nặng, không phải số con cố định trong mỗi ký.';
  assert.equal(crab.descriptionSha256,createHash('sha256').update(body).digest('hex'));
  const data=getCatalogDescriptionFacts(input(crab,body));assert.equal(data?.sample,undefined);assert.ok(data);
  const html=render(data); for(const text of ['Đặc điểm và quy cách','Đơn vị tính','Cỡ vừa','Khoảng 3 con/kg','Cỡ lớn','Khoảng 1–2 con/kg'])assert.ok(html.includes(text));
  assert.doesNotMatch(html,/đã mua|xác minh|thông tin minh họa/i);
  for(const field of [{id:'other'},{description:'Cập nhật của người bán'},{type:'SERVICE'},{merchant:{id:'other'}},{name:'Mặt hàng khác'}]) assert.equal(getCatalogDescriptionFacts({...input(crab,body),...field}),undefined);
});
test('3 cross-merchant seeds: example text follows actual seller copy, never merged into it',()=>{
  assert.deepEqual(alt.map(s=>s.id.slice(-3)),['662','665','666']);
  for(const row of alt){const original=input(row,row.expectedSellerDescription); const facts=getCatalogDescriptionFacts(original);
    assert.ok(facts.sample);assert.equal(facts.sample.label,'Đặc điểm và quy cách');assert.equal(original.description,row.expectedSellerDescription);
    const html=render(facts);assert.ok(html.includes('Đặc điểm và quy cách'));assert.ok(html.includes(row.description));
    assert.equal(getCatalogDescriptionFacts({...original,description:original.description+'!'}),undefined);
    assert.equal(getCatalogDescriptionFacts({...original,merchant:{id:'someone-else'}}),undefined);
  }
});
test('server sends only the active item and the PDP renders it after real copy; no fixture module in client',()=>{
  const route=readFileSync(new URL('app/(storefront)/products/[id]/page.tsx',src),'utf8');
  const client=readFileSync(new URL('components/enterprise/ProductDetailClient.tsx',src),'utf8');
  assert.match(route,/descriptionFacts=\{getCatalogDescriptionFacts\(item\)\}/);
  assert.doesNotMatch(client,/import \{ getCatalogDescriptionFacts|catalog-specifications\.vi\.json/);
  const h=client.indexOf('>Mô tả</h2>'); assert.ok(h>=0);
  assert.ok(client.indexOf('{item.description ||',h)<client.indexOf('<CatalogDescriptionDetails',h));
  assert.equal(getCatalogDescriptionFacts({id:'absent',type:'PRODUCT',name:'x',merchant:{id:'x'},description:'x'}),undefined);
});
