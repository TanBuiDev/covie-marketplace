import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(name) {
 const u=new URL('../../src/lib/'+name,import.meta.url),p=fileURLToPath(u),m=new Module(p);
 m._compile(ts.transpileModule(readFileSync(u,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);return m.exports;
}
const {catalogMediaFit,CATALOG_UNAVAILABLE_IMAGE}=load('catalog-media-policy.ts');
const {homeCardImageProps}=load('home-card-images.ts');
const surfaces=['card','popular','favorite','thumbnail','gallery','zoom','seller-preview'];
test('merchant image types on every surface stay fully contained',()=>{
 const srcs=['/api/v1/catalog/items/test/images/photo','https://cdn.example.test/image.jpg?sig=a%2Fb','blob:https://example.test/123','/studio/item-service.png','/studio/item-produce.png','/studio/item-cleaning.jpg?external=1'];
 for(const type of ['PRODUCT','SERVICE',undefined]) for(const surface of surfaces) for(const src of srcs) assert.equal(catalogMediaFit(src,surface,type),'contain');
});
test('only verified 4:3 editorial cleaning service preview can cover',()=>{
 for(const surface of surfaces) {
  assert.equal(catalogMediaFit('/studio/item-cleaning.jpg',surface,'SERVICE'),['card','favorite','popular'].includes(surface)?'cover':'contain');
  assert.equal(catalogMediaFit('/studio/item-cleaning.jpg',surface,'PRODUCT'),'contain');
 }
 assert.match(readFileSync(new URL('../../public'+CATALOG_UNAVAILABLE_IMAGE,import.meta.url),'utf8'),/<svg/);
});
test('no derivative URL generation for arbitrary uploaded/proxy/signed content',()=>{
 for(const src of ['/api/v1/catalog/items/id/images/id2','https://cdn.example.test/image.webp?token=abc','blob:https://example.test/key']) assert.deepEqual(homeCardImageProps(src,'320px'),{src});
 const authored=homeCardImageProps('/studio/item-produce.png','320px');assert.match(authored.src,/\/studio\/cards\//);assert.match(authored.srcSet,/240w/);
});
