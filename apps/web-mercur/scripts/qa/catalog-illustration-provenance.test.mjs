import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(relative, overrides = {}) {
  const file = fileURLToPath(new URL('../../src/' + relative, import.meta.url));
  const localRequire = createRequire(file);
  const m = { exports: {} };
  const js = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  }).outputText;
  new Function('require', 'module', 'exports', js)(
    name => Object.hasOwn(overrides, name) ? overrides[name] : localRequire(name), m, m.exports,
  );
  return m.exports;
}

// Synthetic identifiers/metadata below are only unit-test fixtures. They
// never enter the actual catalog manifest or database and are not photos.
const mediaId = '11111111-1111-4111-8111-111111111111';
const ordinary = '22222222-2222-4222-8222-222222222222';
const itemId = '33333333-3333-4333-8333-333333333333';
const merchantId = '44444444-4444-4444-8444-444444444444';
const photo = {
  creator: 'Test photographer', creatorUrl: 'https://example.test/creator',
  sourceUrl: 'https://example.test/photo/11', title: 'Test source page',
  license: 'Test license', licenseUrl: 'https://example.test/license', modifications: 'Test resize and re-encode disclosure',
  imageSha256: 'a'.repeat(64),
};
const src = '/api/v1/catalog/items/' + itemId + '/images/' + mediaId;
const real = '/api/v1/catalog/items/' + itemId + '/images/' + ordinary;
const origin = 'https://shop.example.test';
const policy = load('lib/catalog-illustration-provenance.ts');
const lookup = policy.createCatalogIllustrationLookup({ [mediaId]: photo });

test('the real manifest contains only valid exact media UUID and provenance records', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../src/lib/covie/catalog-illustration-provenance.json', import.meta.url),'utf8'));
  assert.doesNotThrow(() => policy.createCatalogIllustrationLookup(manifest));
  assert.equal(policy.catalogIllustrationForImage('/studio/catalog-image-unavailable.svg'), undefined);
});

test('each of the seven staged and reviewed real media entries resolves its own exact provenance', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../src/lib/covie/catalog-illustration-provenance.json', import.meta.url),'utf8'));
  const expected = [
    '01a2c2cd-d28e-7ef0-9e48-c0609ee47d34',
    '01a2c2ce-a993-7836-a560-f7a967e8ca14',
    '01a2c2ce-5e9a-718e-9788-268ed83a6085',
    '01a2c2ce-7686-7c49-9136-48696abd4acb',
    '01a2c2ce-bcb3-7e0f-ab5d-10c5209ecdfc',
    '01a2c2ce-d09b-7d02-9801-38c178c98420',
    '01a2c2ce-8e81-7ae5-b402-e51cbf6a3990',
  ].sort();
  assert.deepEqual(Object.keys(manifest).sort(), expected);
  assert.equal(new Set(Object.values(manifest).map(p=>p.imageSha256)).size,7);
  for (const [id, meta] of Object.entries(manifest)) {
    const route = '/api/v1/catalog/items/' + itemId + '/images/' + id;
    assert.deepEqual(policy.catalogIllustrationForImage(route), meta);
    assert.equal(policy.catalogIllustrationForImage('https://unrelated.example.test'+route, origin, id),undefined);
    assert.equal(policy.catalogIllustrationForImage(route, origin, ordinary),undefined);
  }
  assert.equal(Object.values(manifest).filter(p=>p.license==='CC BY-SA 4.0').length,1);
  assert.equal(Object.values(manifest).filter(p=>p.license==='CC BY 2.0').length,2);
  assert.equal(Object.values(manifest).filter(p=>p.license==='Pexels License').length,4);
});

test('exact proxy ID is the only identity, not item/category/title or other URL', () => {
  assert.deepEqual(lookup(src), photo);
  assert.deepEqual(lookup(origin + src, origin), photo);
  assert.deepEqual(lookup(origin + src, origin, mediaId), photo);
  assert.equal(lookup(origin + src, undefined, mediaId), undefined);
  assert.deepEqual(lookup('/api/v1/merchants/' + merchantId + '/catalog-items/' + itemId + '/images/' + mediaId), photo);
  assert.deepEqual(lookup('/api/v1/admin/catalog-items/' + itemId + '/images/' + mediaId), photo);
  assert.deepEqual(lookup('/api/v1/media/' + mediaId + '/catalog-preview'), photo);
  assert.equal(lookup(real), undefined);
  assert.equal(lookup(src, origin, ordinary), undefined);
  assert.equal(lookup(real, origin, mediaId), undefined);
  assert.equal(lookup(src, origin, 'bad-id'), undefined);
  assert.equal(lookup('https://different.example.test' + src, origin), undefined);
  assert.equal(lookup('https://different.example.test' + src, origin, mediaId), undefined);
  assert.equal(lookup(origin + src + '?fake=1', origin), undefined);
  assert.equal(lookup(src + '#tail'), undefined);
  assert.equal(lookup('//' + 'shop.example.test' + src, origin), undefined);
  assert.equal(lookup('https://user:pass@shop.example.test' + src, origin), undefined);
  for (const unknown of ['', '/studio/catalog-image-unavailable.svg', '/studio/item-cleaning.jpg', 'blob:https://shop.example.test/' + mediaId,
    '/products/' + mediaId, '/api/v1/catalog/items/' + mediaId + '/images/' + ordinary]) assert.equal(lookup(unknown),undefined);
});

test('unsafe or incomplete provenance cannot become a buyer-facing link', () => {
  for (const record of [
    { ...photo, creator: '' }, { ...photo, sourceUrl: 'javascript:alert(1)' },
    { ...photo, licenseUrl: 'http://example.test' }, { ...photo, creatorUrl: 'data:text/html,hi' },
    { ...photo, title: ' ' }, { ...photo, modifications: '' }, { ...photo, imageSha256: 'wrong' }, { ...photo, imageSha256: undefined },
    { ...photo, sourceUrl: 'https://user:pass@example.test/photo' },
  ]) assert.throws(() => policy.createCatalogIllustrationLookup({ [mediaId]: record }));
  assert.throws(() => policy.createCatalogIllustrationLookup({ [mediaId.toUpperCase().replace('1','A')]: photo }));
  assert.throws(() => policy.createCatalogIllustrationLookup({ 'not-a-uuid': photo }));
});

const home = load('lib/home-card-images.ts');
const mediaPolicy = load('lib/catalog-media-policy.ts');
const { CatalogMediaImage } = load('components/commerce/CatalogMediaImage.tsx', {
  '@/lib/home-card-images': home,
  '@/lib/catalog-media-policy': mediaPolicy,
  '@/lib/catalog-illustration-provenance': { catalogIllustrationForImage: lookup },
  '@/lib/use-catalog-image-origin': load('lib/use-catalog-image-origin.ts'),
});
const { CatalogIllustrationCredit } = load('components/commerce/CatalogIllustrationCredit.tsx');
const image = (source, surface, extras = {}) => renderToStaticMarkup(React.createElement(CatalogMediaImage, {
  src: source, alt: 'Tên mặt hàng', surface, className: 'h-full w-full', ...extras,
}));

test('label and accessible indication appear for exact reviewed images on every surface; source never changes', () => {
  for (const surface of ['card','popular','favorite','thumbnail','gallery','zoom','seller-preview']) {
    const html = image(src, surface);
    assert.ok(html.includes('data-media-illustration="true"'), surface);
    assert.ok(html.includes('Ảnh minh họa'), surface);
    assert.ok(html.includes('alt="Ảnh minh họa: Tên mặt hàng"'), surface);
    assert.ok(html.includes('src="' + src + '"'), surface);
    assert.ok(!html.includes('/studio/cards/'), surface);
    assert.ok(html.includes('data-media-fit="contain"'), surface);
    assert.ok(html.includes('covie-catalog-illustration-thumb') === (surface === 'thumbnail'), surface);
  }
});

test('ordinary or replacement image and old missing-image sentinel never inherit disclosure', () => {
  for (const source of [real, '/studio/catalog-image-unavailable.svg', 'https://images.example.test/photo.jpg', '']) {
    const html = image(source, 'card');
    assert.ok(!html.includes('data-media-illustration'));
    assert.ok(!html.includes('covie-catalog-illustration-label'));
    assert.ok(!html.includes('covie-catalog-illustration-thumb'));
    if (!source || source === '/studio/catalog-image-unavailable.svg') {
      assert.ok(html.includes('data-media-unavailable="true"'));
    }
  }
});

test('credit is collapsed by default, with accessible source control and intact attribution', () => {
  const html = renderToStaticMarkup(React.createElement(CatalogIllustrationCredit,{provenance:photo}));
  assert.match(html, /^<details(?=[\s>])(?![^>]*\bopen(?:=|\s|>))/);
  assert.match(html, /<summary[^>]*>Nguồn ảnh<\/summary>/);
  const control=html.match(/<summary[^>]*>(.*?)<\/summary>/)?.[1];
  assert.equal(control, 'Nguồn ảnh');
  for (const value of ['Ảnh minh họa', photo.creator, photo.title, photo.license,
    photo.creatorUrl, photo.sourceUrl, photo.licenseUrl, photo.modifications, 'noopener noreferrer',
    'Không xác nhận mẫu mã, tình trạng, chứng nhận của sản phẩm hoặc đơn vị thực hiện dịch vụ.']) assert.ok(html.includes(value),value);
});

test('all seven registered photos keep full provenance in data and present only necessary concise customer notices',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../../src/lib/covie/catalog-illustration-provenance.json',import.meta.url),'utf8'));
  assert.equal(Object.keys(manifest).length,7);
  for(const entry of Object.values(manifest)){
    const html=renderToStaticMarkup(React.createElement(CatalogIllustrationCredit,{provenance:entry}));
    assert.match(html,/<summary[^>]*>Nguồn ảnh<\/summary>/);
    assert.ok(html.includes(entry.creator));assert.ok(html.includes(entry.sourceUrl));assert.ok(html.includes(entry.licenseUrl));
    assert.ok(entry.modifications.includes('metadata'));assert.ok(!html.includes(entry.modifications));
    if(entry.license.startsWith('CC BY'))assert.match(html,/thu nhỏ, chuyển định dạng.+Bản chuyển đổi theo cùng giấy phép/);
    else assert.ok(!html.includes('Thay đổi đối với ảnh:'));
  }
});

const { ImageLightbox } = load('components/commerce/ImageLightbox.tsx', {
  '@/components/commerce/CatalogMediaImage': { CatalogMediaImage },
  '@/components/enterprise/NotificationHost': { NotificationSlot: () => null },
  '@/components/commerce/CatalogIllustrationCredit': { CatalogIllustrationCredit },
  '@/lib/catalog-illustration-provenance': { catalogIllustrationForImage: lookup },
  '@/lib/use-catalog-image-origin': load('lib/use-catalog-image-origin.ts'),
  '@/components/atoms/Button/Button': { Button: ({children, variant: _variant, ...props}) => React.createElement('button',props,children) },
});
test('gallery credit follows selected photo, not the listing: adjacent ordinary image has no credit', () => {
  const html = renderToStaticMarkup(React.createElement(ImageLightbox,{src,images:[src,real],alt:'Tên mặt hàng'}));
  assert.ok(html.includes('data-testid="catalog-illustration-credit"'));
  assert.ok(html.includes(photo.sourceUrl));
  assert.ok(html.includes('Xem ảnh 1, ảnh minh họa'));
  assert.ok(html.includes('aria-label="Xem ảnh 2"'));
  const next = renderToStaticMarkup(React.createElement(ImageLightbox,{src:real,images:[real,src],alt:'Tên mặt hàng'}));
  assert.ok(!next.includes('data-testid="catalog-illustration-credit"'));
  assert.ok(next.includes('Xem ảnh 2, ảnh minh họa'));
});
