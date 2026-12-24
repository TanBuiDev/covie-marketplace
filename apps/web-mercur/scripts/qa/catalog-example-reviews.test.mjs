// Local-only regression for the explicitly illustrative (not customer) review surface.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(import.meta.url);
const fixture = JSON.parse(readFileSync(new URL('../../src/lib/catalog-example-reviews.json', import.meta.url), 'utf8'));
const crab = '01a2a402-453e-74a1-9b4c-31579b05e3c6';
const locksmith = '66666666-6666-4666-8666-666666666662';
const cleaning = '66666666-6666-4666-8666-666666666666';
const base = new URL('../../src/', import.meta.url);

// Render the actual JSX without executing Next.js, loading the server, or connecting to an account.
function renderExampleReviews(rows) {
  const ts = require('typescript');
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const src = new URL('components/enterprise/CatalogExampleReviews.tsx', base);
  const filename = fileURLToPath(src);
  const { outputText } = ts.transpileModule(readFileSync(src, 'utf8'), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  const compiled = new (require('node:module').Module)(filename);
  compiled.filename = filename;
  compiled.paths = require('node:module').Module._nodeModulePaths(fileURLToPath(new URL('.', src)));
  compiled._compile(outputText, filename);
  return renderToStaticMarkup(React.createElement(compiled.exports.CatalogExampleReviews, { rows }));
}
test('seed includes all 61 allowlisted product/service IDs with 62 unique written examples', () => {
  assert.equal(fixture.schemaVersion, 1);
  assert.equal(fixture.origin, 'COVIE_ILLUSTRATIVE');
  assert.equal(Object.keys(fixture.items).length, 61);
  const comments = new Set();
  for (const [id, rows] of Object.entries(fixture.items)) {
    assert.match(id, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/);
    assert.ok(rows.length > 0);
    assert.equal(new Set(rows.map(row => row.persona)).size, rows.length);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row).sort(), ['comment','persona','score']);
      assert.ok(Number.isInteger(row.score) && row.score >= 1 && row.score <= 5);
      assert.ok(row.persona.trim() && row.comment.length > 45 && !comments.has(row.comment));
      comments.add(row.comment);
    }
  }
  assert.equal(comments.size, 62);
  assert.ok(fixture.items[locksmith][0].comment.includes('khóa'));
  assert.ok(fixture.items[cleaning][0].comment.includes('vệ sinh'));
});
test('crab detail discloses example authors and stars without customer verification or reputation', () => {
  const html = renderExampleReviews(fixture.items[crab]);
  assert.match(html, /aria-describedby="catalog-data-disclosure"/);
  assert.match(html, /aria-label="Thông tin về đánh giá"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /hidden/);
  const source = readFileSync(new URL('components/enterprise/CatalogExampleReviews.tsx', base), 'utf8');
  assert.match(source, /không phải đánh giá của khách đã mua/);
  assert.match(source, /createPortal/);
  for(const row of fixture.items[crab]) assert.ok(html.includes(row.persona));
  assert.equal((html.match(/trên 5 sao/g) || []).length, 2);
  assert.doesNotMatch(html, /Đánh giá mẫu|Nhân vật mẫu:|\(mẫu\)|CoVie biên soạn|Nhận xét tham khảo/);
  assert.doesNotMatch(html, /Đã mua hàng|verifiedPurchase|aggregateRating|reviewCount/);
});
test('unknown items show no sample block', () => {
  assert.equal(fixture.items['an-external-product'], undefined);
  assert.equal(renderExampleReviews([]), '');
});
test('customer ledger remains separate; route looks up confirmed item ID, not a URL parameter', () => {
  const route = readFileSync(new URL('app/(storefront)/products/[id]/page.tsx', base), 'utf8');
  assert.match(route, /reviews=\{reviews\}/);
  assert.match(route, /exampleReviews=\{getCatalogExampleReviews\(item\.id\)\}/);
  const ui = readFileSync(new URL('components/enterprise/ProductDetailClient.tsx', base), 'utf8');
  assert.match(ui, /reviews\.averageRating\.toFixed\(1\)/);
  assert.match(ui, /rev\.verifiedPurchase/);
  assert.match(ui, /href="#reviews"/);
  assert.match(ui, /showExampleReviews = reviews\.reviewCount === 0 && reviews\.items\.length === 0/);
  assert.match(ui, /<CatalogExampleReviews rows=\{exampleReviews\}/);
});