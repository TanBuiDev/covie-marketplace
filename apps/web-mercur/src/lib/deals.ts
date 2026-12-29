import { formatVnd, type CovieCatalogItem, type CovieMoney } from './covie-api';

export const kinds = {
  VOUCHER: 'Voucher cửa hàng',
  SALE: 'Giảm giá theo giờ',
  COMBO: 'Combo sản phẩm',
  BULK: 'Mua nhiều giảm giá',
  SHIPPING: 'Miễn phí giao hàng',
  RETURNING: 'Tri ân khách cũ'
};
export type Kind = keyof typeof kinds;
export type Deal = {
  id: string;
  merchantId: string;
  merchantName: string;
  code: string;
  title: string;
  kind: Kind;
  discountType: string;
  discountValue: number;
  minimum: number;
  minQuantity: number;
  startsAt: string;
  endsAt: string;
  state: string;
  itemIds: string[];
};
export type OfferProductCard = Omit<CovieCatalogItem, 'merchant'> & {
  variantId: string;
  variantName: string;
  locationId: string;
  promotion?: {
    originalPrice: CovieMoney;
    promotionalPrice: CovieMoney;
    startsAt: string;
    endsAt: string;
    evaluatedAt: string;
  };
};
export type Offer = { deal: Deal; products: Record<string, string>; productCards?: OfferProductCard[] };
export type Feed = { enabled: boolean; offers: Offer[]; serverNow?: string };

/** Transport/schema failures are not an empty or disabled promotion feed. */
export function isDealFeed(value: unknown): value is Feed {
  if (!value || typeof value !== 'object') return false;
  const feed = value as Feed;
  if (typeof feed.enabled !== 'boolean' || !Array.isArray(feed.offers)) return false;
  return feed.offers.every(offer => {
    if (!offer || typeof offer !== 'object' || !offer.deal || typeof offer.deal !== 'object') return false;
    const d = offer.deal;
    return [d.id, d.merchantId, d.merchantName, d.code, d.title, d.discountType, d.startsAt, d.endsAt, d.state].every(v => typeof v === 'string') &&
      Object.hasOwn(kinds, d.kind) &&
      [d.discountValue, d.minimum, d.minQuantity].every(Number.isFinite) &&
      Array.isArray(d.itemIds) && d.itemIds.every(v => typeof v === 'string') &&
      !!offer.products && typeof offer.products === 'object' && !Array.isArray(offer.products) &&
      Object.values(offer.products).every(v => typeof v === 'string') &&
      (offer.productCards === undefined || (Array.isArray(offer.productCards) &&
        offer.productCards.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.variantName === 'string')));
  });
}

export function matchesOfferSearch(query: string, values: string[]) {
  const normalize = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
  return normalize(values.join(' ')).includes(normalize(query.trim()));
}

/** Older feeds can still show campaign conditions, but never quote a promotional product price. */
export function activeOffers(feed: Feed | undefined, serverTime: number | undefined): Offer[] {
  if (!feed?.enabled) return [];
  return feed.offers.filter(({deal}) => deal.state === 'ACTIVE' &&
    (serverTime === undefined || (Date.parse(deal.startsAt) <= serverTime && serverTime < Date.parse(deal.endsAt))));
}

/** One visible card per product, with an exact variant/branch and only a backend-quoted active SALE price. */
export function selectPromotedProducts(
  offers: Offer[], filter: Kind | 'ALL', query: string, serverTime: number | undefined,
): Array<OfferProductCard & { merchant: CovieCatalogItem['merchant'] }> {
  if (serverTime === undefined || !Number.isFinite(serverTime) || (filter !== 'ALL' && filter !== 'SALE')) return [];
  const selected = new Map<string, OfferProductCard & { merchant: CovieCatalogItem['merchant'] }>();
  for (const {deal, productCards} of offers) {
    if (deal.state !== 'ACTIVE' || deal.kind !== 'SALE' || deal.minQuantity !== 1 ||
        !(Date.parse(deal.startsAt) <= serverTime && serverTime < Date.parse(deal.endsAt))) continue;
    for (const product of productCards ?? []) {
      const quote = product.promotion;
      if (product.inStock === false || !quote?.originalPrice || !quote.promotionalPrice || !product.variantId || !product.locationId || product.type !== 'PRODUCT' ||
          !Number.isFinite(Date.parse(quote.evaluatedAt)) ||
          !(Date.parse(quote.startsAt) <= serverTime && serverTime < Date.parse(quote.endsAt)) ||
          quote.originalPrice.currency !== 'VND' || quote.promotionalPrice.currency !== 'VND' ||
          !Number.isSafeInteger(quote.originalPrice.amount) || !Number.isSafeInteger(quote.promotionalPrice.amount) ||
          quote.promotionalPrice.amount <= 0 || quote.promotionalPrice.amount >= quote.originalPrice.amount ||
          product.priceFrom?.currency !== quote.originalPrice.currency || product.priceFrom.amount !== quote.originalPrice.amount ||
          quote.originalPrice.amount < deal.minimum || (deal.itemIds.length > 0 && !deal.itemIds.includes(product.id)) ||
          !matchesOfferSearch(query, [deal.code, deal.merchantName, deal.title, product.name, product.variantName])) continue;
      const previous = selected.get(product.id);
      if (!previous || quote.promotionalPrice.amount < previous.promotion!.promotionalPrice.amount) {
        selected.set(product.id, {...product, merchant: {id: deal.merchantId, name: deal.merchantName, slug: deal.merchantId}});
      }
    }
  }
  return [...selected.values()];
}
export type Saving = {
  title: string;
  code: string;
  kind: Kind;
  itemDiscount: number;
  shippingDiscount: number;
  originalFee?: number;
  originalSubtotal: number;
};
export const date = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
export const benefit = (d: Pick<Deal, 'kind' | 'discountType' | 'discountValue'>) =>
  d.kind === 'SHIPPING'
    ? 'Miễn phí giao hàng'
    : 'Giảm ' + (d.discountType === 'PERCENT' ? d.discountValue + '%' : formatVnd(d.discountValue));
export const rule = (kind: Kind, n: number) =>
  ({
    VOUCHER: 'Nhập mã khi thanh toán.',
    SALE: 'Tự động giảm trong thời gian diễn ra chương trình.',
    COMBO:
      'Mua đủ các món. Giảm một bộ mỗi đơn, tính theo phiên bản có giá thấp nhất trong giỏ cho từng món.',
    BULK: 'Từ ' + n + ' đơn vị cùng một mặt hàng, tính cả các phiên bản khác nhau.',
    SHIPPING: 'Áp dụng khi cửa hàng giao hàng và đã có phí giao cụ thể.',
    RETURNING: 'Dành cho khách có ít nhất một đơn hoàn tất tại cửa hàng.'
  })[kind];
