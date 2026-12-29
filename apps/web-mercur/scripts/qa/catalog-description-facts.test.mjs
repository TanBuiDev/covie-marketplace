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
test('seller crab description unlocks exact weight grades, rendering product facts not seller verification',()=>{
  const crab=specs.find(i=>i.name==='Cua gạch Cà Mau');
  const body='Cua gạch Cà Mau bán theo ký, có hai cỡ để chọn theo cách lên món. Cỡ vừa khoảng 3 con/kg, tiện chia phần khi hấp; cỡ lớn khoảng 1–2 con/kg nếu thích con to hơn. Số con là ước tính theo cân nặng, không phải số con cố định trong mỗi ký.';
  assert.equal(crab.descriptionSha256,createHash('sha256').update(body).digest('hex'));
  const data=getCatalogDescriptionFacts(input(crab,body));assert.ok(data);
  const html=render(data); for(const text of ['Đặc điểm và quy cách','Cỡ vừa','Khoảng 3 con/kg','Cỡ lớn','Khoảng 1–2 con/kg'])assert.ok(html.includes(text));
  assert.doesNotMatch(html,/đã mua|xác minh|thông tin minh họa/i);
  for(const field of [{id:'other'},{description:'Cập nhật của người bán'},{type:'SERVICE'},{merchant:{id:'other'}},{name:'Mặt hàng khác'}]) assert.equal(getCatalogDescriptionFacts({...input(crab,body),...field}),undefined);
});
test('editorial sample descriptions are never displayed as seller facts',()=>{
  for(const row of alt) assert.equal(getCatalogDescriptionFacts(input(row,row.expectedSellerDescription)),undefined);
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
