import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createRequire,Module} from 'node:module';
import {fileURLToPath} from 'node:url';
const src=new URL('../../src/',import.meta.url),req=createRequire(import.meta.url),ts=req('typescript');
const get = p=>readFileSync(new URL(p,src),'utf8');
const u=new URL('lib/catalog-purchasing.ts',src), f=fileURLToPath(u), compiled=new Module(f);
compiled._compile(ts.transpileModule(get('lib/catalog-purchasing.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {isCatalogOfferBuyable,catalogQuantityLimit,clampCatalogQuantity,MAX_UNTRACKED_SELECTION,explicitPdpLinkIssue}=compiled.exports;
const offer={locationVariantId:'offer',available:true,price:{amount:17000,currency:'VND'},stockQuantity:7};

test('actual positive tracked stock supports bounded quantity; no item identity override',()=>{
  assert(isCatalogOfferBuyable(offer));
  assert.equal(catalogQuantityLimit(offer),7);
  assert.equal(clampCatalogQuantity(10,7),7);
  assert.equal(clampCatalogQuantity(2,7),2);
  assert.equal(clampCatalogQuantity(1,catalogQuantityLimit({...offer,stockQuantity:1})),1);
});
test('zero, inactive, missing and invalid offers are not buyable',()=>{
  for(const bad of [null, {...offer,stockQuantity:0}, {...offer,available:false}, {...offer,stockQuantity:-1}, {...offer,stockQuantity:0.5}, {...offer,locationVariantId:''}, {...offer,price:{amount:-1}}, {...offer,price:{amount:NaN}}]) {
    assert.equal(isCatalogOfferBuyable(bad),false);assert.equal(catalogQuantityLimit(bad),0);
  }
  assert.equal(clampCatalogQuantity(2,0),0);
});
test('null stock means untracked, not zero or 99 units in inventory; service may be booked',()=>{
  assert(isCatalogOfferBuyable({...offer,stockQuantity:null}));
  assert.equal(catalogQuantityLimit({...offer,stockQuantity:null}),MAX_UNTRACKED_SELECTION);
  assert(!isCatalogOfferBuyable({...offer,available:false,stockQuantity:null}));
});
test('only API review data renders, zero and failed reads stay distinct',()=>{
  const route=get('app/(storefront)/products/[id]/page.tsx');
  const detail=get('components/enterprise/ProductDetailClient.tsx'),card=get('components/enterprise/EnterpriseProductCard.tsx');
  for(const path of ['lib/catalog-example-stock.json','lib/catalog-example-reviews.json','lib/catalog-example-review-scores.json'])
    assert(!existsSync(new URL(path,src)));
  for(const s of [route,detail,card])assert.doesNotMatch(s,/exampleReviews|exampleScore|exampleVariantStock|CatalogDataInfo|catalog-example|sampleAverage/);
  assert.match(detail,/reviews\.failure \?/); assert.match(detail,/reviews\.reviewCount > 0/);
  assert.match(detail,/Chưa có đánh giá từ người mua/);assert.match(detail,/reviews\.items\.map/);
  assert.match(card,/rating\.reviewCount > 0/);assert.match(card,/Chưa có đánh giá từ người mua/);
});
test('no unrelated product image is substituted, category artwork remains available',()=>{
  const api=get('lib/covie-api.ts'),resolver=api.slice(api.indexOf('export function resolveItemImage'),api.indexOf('export type CategoryVisual'));
  assert.match(resolver,/return CATALOG_UNAVAILABLE_IMAGE/);
  assert.doesNotMatch(resolver,/studio\/item-|studio\/cat-/);
  assert.match(api,/CATEGORY_VISUAL_BY_SLUG/);
});
test('buyer payment availability and genuine server quote remain explicit',()=>{
  for(const name of ['EnterpriseFooter','EnterpriseHeader']) {
    const s=get('components/enterprise/'+name+'.tsx');
    assert.match(s,/CoVie chưa hỗ trợ thanh toán trực tuyến\. Bạn thanh toán trực tiếp với cửa hàng\./);
    assert.doesNotMatch(s,/chế độ thử nghiệm|sandbox/i);
    assert.doesNotMatch(s,/Tồn kho và đánh giá có dữ liệu mô phỏng/);
  }
  const route=get('app/(storefront)/checkout/page.tsx');
  const workspace=get('components/checkout/CheckoutWorkspace.tsx');
  const group=get('components/checkout/CheckoutGroup.tsx');
  assert.match(route,/<CheckoutWorkspace/);
  assert.match(workspace,/<CheckoutGroup/);
  assert.match(group,/checkouts\/preview/);
  assert.match(workspace,/checkouts\/commit/); // individual NEED flow
  assert.match(workspace,/checkouts\/batch\/commit/);
  assert.match(workspace,/checkouts\/batch\/result/);
  assert.match(workspace,/checkoutToken/);
});

test('nearby search and map show explicit unavailable states but maintain detail links',()=>{
 const url=new URL('lib/nearby.ts',src),file=fileURLToPath(url),compiledNearby=new Module(file);
 compiledNearby._compile(ts.transpileModule(get('lib/nearby.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
 const {hitAvailabilityLabel,hitUrl}=compiledNearby.exports;
 for(const [kind,expected] of [['PRODUCT','Tạm hết hàng'],['SERVICE','Tạm ngưng nhận dịch vụ'],['SHOP',null]]){
   assert.equal(hitAvailabilityLabel({kind,inStock:false}),expected);
   assert.equal(hitAvailabilityLabel({kind,inStock:true}),null);
   assert.equal(hitAvailabilityLabel({kind}),null);
   const url=hitUrl({kind,id:'p',branchId:'b',merchantId:'m'});
   assert.equal(url,kind==='SHOP'?'/sellers/m':'/products/p?location=b');
 }
 for(const file of ['EnterpriseHeader','Nearby'])assert.match(get('components/enterprise/'+file+'.tsx'),/hitAvailabilityLabel\(/);
});

test('explicit PDP link notices protect requested variant and exact branch',()=>{
 const plain={id:'plain',name:'Bánh quế thường',offer:{...offer,stockQuantity:2}};
 const cream={id:'cream',name:'Bánh quế kem',offer:{...offer,stockQuantity:0}};
 assert.deepEqual(explicitPdpLinkIssue([plain,cream],plain,'cream','loc-a','loc-a'),{kind:'variant',requestedName:'Bánh quế kem',suggestedName:'Bánh quế thường',requiresChoice:true});
 assert.equal(explicitPdpLinkIssue([plain,cream],plain,'cream','loc-a','loc-a',true),null);
 assert.equal(explicitPdpLinkIssue([plain,cream],plain,'PLAIN','loc-a','LOC-A'),null);
 assert.equal(explicitPdpLinkIssue([plain,cream],plain),null);
 assert.deepEqual(explicitPdpLinkIssue([plain,cream],plain,'deleted','loc-a','loc-a'),{kind:'variant',requestedName:undefined,suggestedName:'Bánh quế thường',requiresChoice:true});
 assert.deepEqual(explicitPdpLinkIssue([cream],cream,'cream','loc-a','loc-a'),{kind:'variant',requestedName:'Bánh quế kem',suggestedName:undefined,requiresChoice:false});
 assert.deepEqual(explicitPdpLinkIssue([plain],plain,'plain','loc-a','loc-b',true),{kind:'location'});
 assert.deepEqual(explicitPdpLinkIssue([plain],plain,'plain','loc-a',undefined),{kind:'location'});
});