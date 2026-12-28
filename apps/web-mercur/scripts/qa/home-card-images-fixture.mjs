// Synthetic, loopback-only backend for home-card-images.mjs. No database or external services.
import { createServer } from 'node:http';

const categorySlugs = [
  'mon-nau-chin-an-lien', 'banh-ngot-trang-mieng', 'rau-cu-qua-huu-co', 'gao-ngu-coc-sach',
  'trai-cay-dac-san', 'tra-sua-ca-phe-pha-san', 'nuoc-ep-sinh-to-tuoi', 'tra-bup-ca-phe-hat',
  'cham-soc-nha-cua-giat-xa', 'do-dung-nha-bep-tien-ich', 'quan-ao-nam-nu', 'giay-dep-phu-kien',
];
const category = (slug, i) => ({ slug, id: 'c' + i, name: slug, catalogType: 'PRODUCT', sortOrder: i });
const products = ['item-a','ke-go','trai-cay','gao-ngon','sua-khoa','gao-moi','ve-sinh'].map((slug, i) => ({
  id: 'i' + i, slug, name: slug, type: 'PRODUCT', listingKind: 'STANDARD',
  priceFrom: { amount: 10000, currency: 'VND' }, merchant: { name: 'Demo', id: 'm', slug: 'demo' },
}));

createServer((req, res) => {
  if (req.method !== 'GET') {
    res.writeHead(405);
    return res.end();
  }
  const url = new URL(req.url, 'http://127.0.0.1');
  const p = url.pathname;
  let data = {};
  if (p.endsWith('/categories/tree')) data=[{...category('fixture-taxonomy',99),children:categorySlugs.map(category)}];
  if (p.endsWith('/catalog/items/ratings')) data=Object.fromEntries(products.map(item=>[item.id,{averageRating:0,reviewCount:0}]));
  if (p.endsWith('/categories')) data = url.searchParams.has('parentId') ? categorySlugs.map(category) : [category('fixture-taxonomy', 99)];
  if (p.endsWith('/location-areas')||p.endsWith('/location-areas/browse')) data = [];
  if (p.endsWith('/catalog/items')) data = { page: { items: products, hasMore: false } };
  if (p.endsWith('/reviews')) data = { items: [], rating: { averageRating: 0, reviewCount: 0 } };
  if (p.endsWith('/me') || p.endsWith('/session')) res.statusCode = 401;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(data));
}).listen(34742, '127.0.0.1');
