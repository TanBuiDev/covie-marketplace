export interface CovieMoney {
  amount: number;
  currency: string;
}

export interface CovieItemPromotion {
  originalPrice: CovieMoney;
  promotionalPrice: CovieMoney;
  startsAt: string;
  endsAt: string;
  evaluatedAt: string;
}

export interface CovieLocationArea {
  id: string;
  parentId?: string | null;
  areaType: string;
  name: string;
  slug: string;
  status: string;
  sortOrder: number;
}

export interface CovieCategory {
  id: string;
  parentId?: string | null;
  name: string;
  slug: string;
  catalogType: 'PRODUCT' | 'SERVICE';
  sortOrder: number;
  children?: CovieCategory[];
}

export interface ShoppingCard extends CovieCatalogItem {
 imageId?:string;createdAt:string;inStock:boolean;reason:'SHOP'|'RELATED'|'PAIR'|'FOLLOWING'|'RECENT'
}
export async function fetchSuggestions(id:string){
 return (await serverGet<ShoppingCard[]>('/catalog/items/'+encodeURIComponent(id)+'/suggestions')) || []
}
export interface CovieCatalogItem {
  id: string;
  type: 'PRODUCT' | 'SERVICE';
  listingKind: 'STANDARD' | 'RESALE' | string;
  name: string;
  slug: string;
  merchant: {
    id: string;
    name: string;
    slug: string;
  };
  resolvedLocation?: {
    id: string;
    name: string;
    addressText: string;
    distanceMeters?: number;
    resolutionSource?: string;
  };
  priceFrom?: CovieMoney;
  primaryMedia?: { id?: string; url?: string } | null;
  primaryImage?: { url?: string } | null;
  primaryImageUrl?: string | null;
  variantId?: string;
  variantName?: string;
  locationId?: string;
  promotion?: CovieItemPromotion | null;
}

export interface CovieVariantOffer {
  locationVariantId: string;
  available: boolean;
  price: CovieMoney;
  preparationTimeMinutes?: number;
  promotion?: CovieItemPromotion | null;
  stockQuantity?: number | null;
}

export interface CovieVariant {
  id: string;
  name: string;
  defaultVariant: boolean;
  optionValueIds: string[];
  offer?: CovieVariantOffer | null;
}

export interface CovieMerchantContact {
  id: string;
  type: string;
  value: string;
  primary: boolean;
}

export interface CovieMerchant {
  logo?: {id:string};
  cover?: {id:string};
  id: string;
  name: string;
  slug: string;
  description?: string;
  locations?: Array<{
    id: string;
    name: string;
    addressText: string;
  }>;
  contacts?: CovieMerchantContact[];
  reputation?: {
    eligibleOrders: number;
    completedOrders: number;
    completionRateBasisPoints: number;
  };
  capabilities?: {
    catalogTypes: string[];
  };
}

export interface CovieItemDetail {
  id: string;
  slug: string;
  type: 'PRODUCT' | 'SERVICE';
  listingKind: string;
  name: string;
  description?: string;
  merchant: CovieMerchant;
  resolvedLocation?: {
    id: string;
    name: string;
    addressText: string;
    distanceMeters?: number;
  };
  media?: Array<{ id?: string; url: string; alt?: string }>;
  options?: Array<{ id: string; name: string; values: Array<{ id: string; label: string }> }>;
  variants: CovieVariant[];
}

export interface CovieReview {
  id: string;
  rating: number;
  comment: string;
  reviewer?: { displayName?: string };
  verifiedPurchase?: boolean;
  createdAt: string;
}

export interface CovieCartItem {
  id: string;
  locationVariantId: string;
  catalogItemId?: string;
  itemName?: string;
  variantName?: string;
  quantity: number;
  priceSnapshot?: number;
  unitPrice?: CovieMoney;
  lineTotal?: CovieMoney;
}

export interface CovieCart {
  id: string;
  version: number;
  cartType?: 'PRODUCT' | 'SERVICE' | string;
  merchantId?: string;
  merchantName?: string;
  merchantLocationId?: string;
  locationName?: string;
  items: CovieCartItem[];
  subtotal?: CovieMoney;
}

export function getCartItemUnitPrice(item: CovieCartItem): number {
  if (typeof item.priceSnapshot === 'number') return item.priceSnapshot;
  if (typeof item.unitPrice?.amount === 'number') return item.unitPrice.amount;
  return 0;
}

export function getCartItemLineTotal(item: CovieCartItem): number {
  if (typeof item.lineTotal?.amount === 'number') return item.lineTotal.amount;
  return getCartItemUnitPrice(item) * item.quantity;
}

export function getCartSubtotal(cart: CovieCart): number {
  if (typeof cart.subtotal?.amount === 'number') return cart.subtotal.amount;
  return cart.items.reduce((sum, item) => sum + getCartItemLineTotal(item), 0);
}

export interface CovieMe {
  id?: string;
  userId?: string;
  email?: string;
  displayName?: string;
  phone?: string | null;
  accountStatus?: string;
  version?: number;
  globalRoles?: string[];
  roles?: string[];
  avatarUrl?: string | null;
}

export interface CovieMerchantSummary {
  id: string;
  name: string;
  slug: string;
  status?: string;
  currentUserRole?: 'OWNER' | 'MANAGER' | 'STAFF' | string;
  role?: string;
  version?: number;
}

export const DEFAULT_LOCATION = {
  lat: 10.8012,
  lng: 106.7145,
  radiusMeters: 50000,
  label: 'TP. Hồ Chí Minh',
};

const INTERNAL_API = process.env.COVIE_API_INTERNAL_URL || 'http://127.0.0.1:8081';

export function getApiBase(isServer: boolean): string {
  return isServer ? `${INTERNAL_API}/api/v1` : '/api/v1';
}

export type MoneyValue = number | { amount?: number | null; currency?: string } | null | undefined;

export function extractMoneyAmount(value: MoneyValue): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && typeof value.amount === 'number' && Number.isFinite(value.amount)) {
    return value.amount;
  }
  return null;
}

export function formatVnd(amount?: MoneyValue): string {
  const num = extractMoneyAmount(amount);
  if (num == null || Number.isNaN(num)) return 'Liên hệ';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(num))} ₫`;
}

export function formatDistance(meters?: number | null): string | null {
  if (meters == null || !Number.isFinite(meters)) return null;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(Math.round(meters / 100) / 10).toFixed(1)} km`;
}

export interface ItemRatingSummary {
  averageRating: number;
  reviewCount: number;
}

export interface CovieCmsBlock {
  slotKey: string;
  title: string;
  subtitle?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  enabled: boolean;
  configJson?: Record<string, unknown> | null;
  version?: number;
  etag?: string;
  updatedAt?: string;
}

export interface CovieSeoConfig {
  configKey: string;
  siteTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  canonicalBaseUrl: string;
  version?: number;
  etag?: string;
  updatedAt?: string;
}

export interface CoviePublicStorefrontCms {
  blocks: CovieCmsBlock[];
  seo: CovieSeoConfig;
}

export async function fetchPublicStorefrontCms(): Promise<CoviePublicStorefrontCms | null> {
  try {
    const res = await fetch(`${getApiBase(true)}/storefront/cms`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as CoviePublicStorefrontCms;
  } catch {
    return null;
  }
}

/**
 * Keeps one clean canonical root taxonomy for primary navigation & Home rails,
 * excluding legacy `ui-*` test-seed duplicate roots when canonical roots exist.
 * Direct `/categories/ui-*` routes still resolve cleanly via the full list.
 */
export function getCanonicalRootCategories(categories: CovieCategory[]): CovieCategory[] {
  const canonical = categories.filter((c) => !c.slug.startsWith('ui-'));
  return canonical.length > 0 ? canonical : categories;
}

export async function fetchRatingsForItems(
  itemIds: string[]
): Promise<Record<string, ItemRatingSummary>> {
  const uniqueIds = Array.from(new Set(itemIds.filter(Boolean)));
  const entries = await Promise.all(
    uniqueIds.map(async (id) => {
      const rev = await fetchItemReviews(id);
      return [id, { averageRating: rev.averageRating, reviewCount: rev.reviewCount }] as const;
    })
  );
  return Object.fromEntries(entries);
}

/**
 * Fetches catalog items strictly belonging to a category (and its real child subcategories).
 * Never falls back to unrelated catalog types.
 */
export async function fetchCatalogItemsForCategory(
  category: CovieCategory,
  query: Omit<DiscoverQuery, 'categoryId'> = {}
): Promise<CatalogItemsPage> {
  // The API already walks descendants. One request preserves ordering, totals
  // and pagination across the entire subtree instead of slicing each child.
  return fetchCatalogItems({ ...query, categoryId: category.id });
}

export function completionRatePercent(bps?: number | null): number | null {
  if (bps == null) return null;
  return Math.round(bps / 100);
}

/**
 * Resolves the real media URL from CoVie API first; if an item in the local DB has
 * no uploaded media yet, falls back to crisp studio editorial imagery matching the
 * item/category domain (never broken links or ugly wireframe placeholders).
 */
export function resolveItemImage(item: {
  imageId?:string;
  id?: string;
  slug?: string;
  name?: string;
  type?: string;
  listingKind?: string;
  primaryMedia?: { id?: string; url?: string } | null;
  primaryImage?: { url?: string } | null;
  primaryImageUrl?: string | null;
  media?: Array<{ id?: string; url?: string }>;
}): string {
  const imageId = item.imageId || item.media?.[0]?.id || item.primaryMedia?.id;
  if (item.id && imageId) return `/api/v1/catalog/items/${item.id}/images/${imageId}`;
  const realUrl =
    item.media?.find((m) => m?.url)?.url ||
    item.primaryMedia?.url ||
    item.primaryImage?.url ||
    item.primaryImageUrl;
  if (realUrl && (realUrl.startsWith('http') || realUrl.startsWith('/'))) {
    return realUrl;
  }

  const hay = `${item.slug || ''} ${item.name || ''}`.toLowerCase();
  if (hay.includes('ke-go') || hay.includes('kệ') || item.listingKind === 'RESALE') {
    return '/studio/item-shelf.png';
  }
  if (hay.includes('ve-sinh') || hay.includes('vệ sinh')) {
    return '/studio/item-cleaning.jpg';
  }
  if (hay.includes('sua-khoa') || hay.includes('khóa') || item.type === 'SERVICE') {
    return '/studio/item-service.png';
  }
  if (hay.includes('trai-cay') || hay.includes('trái cây')) {
    return '/studio/item-fruits.jpg';
  }
  if (hay.includes('mat-ong') || hay.includes('mật ong') || hay.includes('gao') || hay.includes('gạo')) {
    return '/studio/cat-rice-grains.jpg';
  }
  return '/studio/item-produce.png';
}

export type CategoryVisual =
  | { type: 'photo'; src: string }
  | { type: 'icon'; iconKey: 'shoes' | 'pet' | 'fruit'; subtitle: string };

const CATEGORY_VISUAL_BY_SLUG: Record<string, CategoryVisual> = {
  // Locally hosted studio photos serve the category rail and navigation without external requests.
  'cong-nghe': { type: 'photo', src: '/studio/cat-tech-technology.webp' },
  'linh-kien-may-tinh': { type: 'photo', src: '/studio/cat-tech-components.webp' },
  'may-tinh-laptop': { type: 'photo', src: '/studio/cat-tech-laptops.webp' },
  'luu-tru': { type: 'photo', src: '/studio/cat-tech-storage.webp' },
  'man-hinh': { type: 'photo', src: '/studio/cat-tech-displays.webp' },
  'thiet-bi-ngoai-vi': { type: 'photo', src: '/studio/cat-tech-peripherals.webp' },
  'thiet-bi-mang': { type: 'photo', src: '/studio/cat-tech-network.webp' },

  // Ẩm thực & Món ngon (3 distinct food visuals)
  'am-thuc-mon-ngon': { type: 'photo', src: '/studio/cat-cooked-meal.jpg' },
  'do-an-tuoi-song-so-che': { type: 'photo', src: '/studio/need-fresh.jpg' },
  'mon-nau-chin-an-lien': { type: 'photo', src: '/studio/cat-cooked-meal.jpg' },
  'banh-ngot-trang-mieng': { type: 'photo', src: '/studio/cat-bakery-dessert.jpg' },

  // Nông sản & Thực phẩm sạch (distinct produce, rice/grains, and fruit visual — zero repeated photos)
  'nong-san-thuc-pham-sach': { type: 'photo', src: '/studio/item-produce.png' },
  'rau-cu-qua-huu-co': { type: 'photo', src: '/studio/item-produce.png' },
  'gao-ngu-coc-sach': { type: 'photo', src: '/studio/cat-rice-grains.jpg' },
  'trai-cay-dac-san': { type: 'photo', src: '/studio/cat-fruits.webp' },

  // Đồ uống & Giải khát (3 distinct drink visuals)
  'do-uong-giai-khat': { type: 'photo', src: '/studio/cat-coffee-milktea.jpg' },
  'tra-sua-ca-phe-pha-san': { type: 'photo', src: '/studio/cat-coffee-milktea.jpg' },
  'nuoc-ep-sinh-to-tuoi': { type: 'photo', src: '/studio/cat-juice-smoothie.jpg' },
  'tra-bup-ca-phe-hat': { type: 'photo', src: '/studio/cat-tea-beans.jpg' },

  // Bách hóa & Đồ gia dụng (2 distinct home/kitchen visuals)
  'bach-hoa-do-gia-dung': { type: 'photo', src: '/studio/cat-home-care.jpg' },
  'cham-soc-nha-cua-giat-xa': { type: 'photo', src: '/studio/cat-home-care.jpg' },
  'do-dung-nha-bep-tien-ich': { type: 'photo', src: '/studio/need-resale.jpg' },

  // Thời trang & Phụ kiện (distinct studio photos for apparel & footwear/accessories)
  'thoi-trang-phu-kien': { type: 'photo', src: '/studio/cat-apparel.jpg' },
  'quan-ao-nam-nu': { type: 'photo', src: '/studio/cat-apparel.jpg' },
  'giay-dep-phu-kien': { type: 'photo', src: '/studio/cat-shoes-accessories.webp' },

  // Dịch vụ Đời sống & Sửa chữa (distinct cleaning, repair, and pet grooming photos)
  'dich-vu-doi-song-sua-chua': { type: 'photo', src: '/studio/item-service.png' },
  'giup-viec-ve-sinh-nha-cua': { type: 'photo', src: '/studio/item-cleaning.jpg' },
  'sua-chua-dien-nuoc-khoa': { type: 'photo', src: '/studio/item-service.png' },
  'cham-soc-thu-cung': { type: 'photo', src: '/studio/cat-pet-care.webp' },
};

export function resolveCategoryVisual(slug?: string, catalogType?: string): CategoryVisual {
  const s = (slug || '').toLowerCase();
  if (CATEGORY_VISUAL_BY_SLUG[s]) {
    return CATEGORY_VISUAL_BY_SLUG[s];
  }
  if (catalogType === 'SERVICE' || s.includes('dich-vu')) {
    return { type: 'photo', src: '/studio/item-service.png' };
  }
  if (s.includes('do-uong')) return { type: 'photo', src: '/studio/cat-coffee-milktea.jpg' };
  if (s.includes('banh')) return { type: 'photo', src: '/studio/cat-bakery-dessert.jpg' };
  if (s.includes('trai-cay')) return { type: 'photo', src: '/studio/item-fruits.jpg' };
  if (s.includes('thoi-trang')) return { type: 'photo', src: '/studio/cat-apparel.jpg' };
  if (s.includes('gia-dung') || s.includes('tap-hoa')) {
    return { type: 'photo', src: '/studio/cat-home-care.jpg' };
  }
  if (s.includes('thanh-ly')) return { type: 'photo', src: '/studio/item-shelf.png' };
  return { type: 'photo', src: '/studio/item-produce.png' };
}

/** Keep the original editorial selection; add one technology entrance, not six near-identical tiles. */
export function getHomeCategoryTiles(roots: CovieCategory[]): CovieCategory[] {
  const technology = roots.find((cat) => cat.slug === 'cong-nghe');
  const seen = new Set<string>();
  const tiles = roots
    .filter((cat) => cat !== technology)
    .flatMap((cat) => cat.children?.length ? cat.children : [cat])
    .filter((cat) => {
      if (cat.slug === 'do-an-tuoi-song-so-che') return false;
      const visual = resolveCategoryVisual(cat.slug, cat.catalogType);
      if (visual.type !== 'photo' || seen.has(visual.src)) return false;
      seen.add(visual.src);
      return true;
    })
    .slice(0, 12);
  if (technology) tiles.splice(2, 0, technology);
  return tiles;
}

export function resolveCategoryImage(slug?: string, catalogType?: string): string {
  const visual = resolveCategoryVisual(slug, catalogType);
  return visual.type === 'photo' ? visual.src : '/studio/item-shelf.png';
}

const SHORT_NAV_LABELS: Record<string, string> = {
  'am-thuc-mon-ngon': 'Ẩm thực',
  'nong-san-thuc-pham-sach': 'Nông sản',
  'do-uong-giai-khat': 'Đồ uống',
  'bach-hoa-do-gia-dung': 'Gia dụng',
  'thoi-trang-phu-kien': 'Thời trang',
  'dich-vu-doi-song-sua-chua': 'Dịch vụ',
};

/**
 * Concise nav label for the horizontal desktop bar while preserving full canonical
 * taxonomy names in mega-menu panel headings, destination page H1s, and API data.
 */
export function getShortCategoryNavLabel(slug: string, fullName: string): string {
  return SHORT_NAV_LABELS[slug.toLowerCase()] || fullName;
}

// ---------------------------------------------------------------------------
// Server-side Public Catalog & Taxonomy Fetchers
// ---------------------------------------------------------------------------
async function serverGet<T>(path: string, retryTransient = false): Promise<T | null> {
  try {
    const res = await fetch(`${INTERNAL_API}/api/v1${path}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      // Never amplify validation/permission/rate-limit errors.
      if (retryTransient && res.status >= 500) {
        return serverGet<T>(path, false);
      }
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return retryTransient ? serverGet<T>(path, false) : null;
  }
}

export async function fetchLocationAreas(): Promise<CovieLocationArea[]> {
  const roots = (await serverGet<CovieLocationArea[]>('/location-areas')) || [];
  const list = Array.isArray(roots) ? roots : [roots];
  const children = await Promise.all(
    list.map(async (loc) => {
      const sub = await serverGet<CovieLocationArea[] | CovieLocationArea>(`/location-areas?parentId=${loc.id}`);
      if (!sub) return [];
      return Array.isArray(sub) ? sub : [sub];
    })
  );
  return [...list, ...children.flat()];
}

export async function fetchCategoriesWithChildren(): Promise<CovieCategory[]> {
  const roots = (await serverGet<CovieCategory[]>('/categories')) || [];
  const enriched = await Promise.all(
    roots.map(async (cat) => {
      const sub = await serverGet<CovieCategory[]>(`/categories?parentId=${cat.id}`);
      return {
        ...cat,
        children: Array.isArray(sub) ? sub : [],
      };
    })
  );
  return enriched;
}

export interface DiscoverQuery {
  q?: string;
  type?: 'PRODUCT' | 'SERVICE';
  listingKind?: 'STANDARD' | 'RESALE';
  categoryId?: string;
  sort?: 'RELEVANCE' | 'DISTANCE' | 'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST';
  minPrice?: number;
  maxPrice?: number;
  pickup?: boolean;
  openNow?: boolean;
  limit?: number;
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  cursor?: string;
  page?: number;
}

export interface CatalogPageInfo {
  pageNumber: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface CatalogItemsPage {
  pagination?: CatalogPageInfo;
  items: CovieCatalogItem[];
  hasMore: boolean;
  nextCursor: string | null;
  unavailable: boolean;
}

export async function fetchCatalogItems(query: DiscoverQuery = {}): Promise<CatalogItemsPage> {
  const params = new URLSearchParams();
  params.set('lat', String(query.lat ?? DEFAULT_LOCATION.lat));
  params.set('lng', String(query.lng ?? DEFAULT_LOCATION.lng));
  params.set('radiusMeters', String(Math.min(50000, query.radiusMeters ?? DEFAULT_LOCATION.radiusMeters)));
  params.set('limit', String(query.limit ?? 24));
  if (query.q) params.set('q', query.q);
  if (query.page != null) params.set('page', String(query.page));
  else if (query.cursor) params.set('cursor', query.cursor);
  if (query.type) params.set('type', query.type);
  if (query.listingKind) params.set('listingKind', query.listingKind);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.sort) params.set('sort', query.sort);
  if (query.minPrice != null) params.set('minPrice', String(query.minPrice));
  if (query.maxPrice != null) params.set('maxPrice', String(query.maxPrice));
  if (query.pickup) params.set('pickup', 'true');
  if (query.openNow) params.set('openNow', 'true');

  const path = `/catalog/items?${params.toString()}`;
  // A first-page temporary server/transport failure gets exactly one retry.
  // Empty, permission, validation and rate-limit responses never expand scope.
  type ApiPage = Partial<CatalogPageInfo> & { items?: CovieCatalogItem[]; hasMore?: boolean; nextCursor?: string | null };
  const data = await serverGet<{ page?: ApiPage }>(path, !query.cursor && (query.page == null || query.page === 1));
  const page = data?.page;
  let pagination: CatalogPageInfo | undefined;
  if (query.page != null && page) {
    const { pageNumber, pageSize, totalItems, totalPages } = page;
    if (typeof pageNumber === 'number' && Number.isSafeInteger(pageNumber) && pageNumber >= 1 &&
        typeof pageSize === 'number' && Number.isSafeInteger(pageSize) && pageSize >= 1 &&
        typeof totalItems === 'number' && Number.isSafeInteger(totalItems) && totalItems >= 0 &&
        typeof totalPages === 'number' && totalPages === Math.ceil(totalItems / pageSize) &&
        pageNumber <= Math.max(1, totalPages)) {
      pagination = { pageNumber, pageSize, totalItems, totalPages };
    }
  }
  // Do not invent a last page or silently render page one if the API is stale.
  const unavailable = !Array.isArray(page?.items) || (query.page != null && !pagination);
  return {
    items: unavailable ? [] : page?.items ?? [],
    hasMore: !unavailable && Boolean(page?.hasMore),
    nextCursor: unavailable ? null : page?.nextCursor ?? null,
    unavailable,
    pagination,
  };
}

export async function fetchCatalogItemDetail(
  itemId: string,
  lat: number = DEFAULT_LOCATION.lat,
  lng: number = DEFAULT_LOCATION.lng,
  locationId?:string
): Promise<CovieItemDetail | null> {
  return serverGet<CovieItemDetail>(
    `/catalog/items/${encodeURIComponent(itemId)}?`+(locationId?'locationId='+encodeURIComponent(locationId):`lat=${lat}&lng=${lng}`)
  );
}

export async function fetchItemReviews(itemId: string): Promise<{
  items: CovieReview[];
  averageRating: number;
  reviewCount: number;
}> {
  const data = await serverGet<{
    items?: CovieReview[];
    rating?: { averageRating?: number; reviewCount?: number };
  }>(`/catalog/items/${encodeURIComponent(itemId)}/reviews`);
  const items = data?.items || [];
  const computedAvg =
    data?.rating?.reviewCount && data.rating.reviewCount > 0
      ? data.rating.averageRating || 0
      : items.length > 0
      ? items.reduce((s, r) => s + r.rating, 0) / items.length
      : 0;
  return {
    items,
    averageRating: Number(computedAvg.toFixed(1)),
    reviewCount: data?.rating?.reviewCount || items.length,
  };
}

export function fetchShowcase(id:string) {
  return serverGet<import('./showcase').Showcase>('/catalog/merchants/'+encodeURIComponent(id)+'/showcase')
}

export async function fetchMerchantProfile(merchantId: string): Promise<CovieMerchant | null> {
  return serverGet<CovieMerchant>(`/catalog/merchants/${encodeURIComponent(merchantId)}`);
}

export async function fetchMerchantItems(merchantId: string) {
  const data = await serverGet<{ page?: { items?: CovieCatalogItem[]; nextCursor?:string }; items?: CovieCatalogItem[] }>(
    `/catalog/merchants/${encodeURIComponent(merchantId)}/items?limit=24`
  );
  return {items:data?.page?.items || data?.items || [], nextCursor:data?.page?.nextCursor};
}

export async function fetchMerchantReviews(merchantId: string): Promise<{
  nextCursor?:string;
  items: CovieReview[];
  averageRating: number;
  reviewCount: number;
}> {
  const data = await serverGet<{
    items?: CovieReview[];
    page?: {nextCursor?:string};
    rating?: { averageRating?: number; reviewCount?: number };
  }>(`/merchants/${encodeURIComponent(merchantId)}/reviews`);
  const items = data?.items || [];
  const avg =
    data?.rating?.reviewCount && data.rating.reviewCount > 0
      ? data.rating.averageRating || 0
      : items.length > 0
      ? items.reduce((s, r) => s + r.rating, 0) / items.length
      : 0;
  return {
    items,
    averageRating: Number(avg.toFixed(1)),
    reviewCount: data?.rating?.reviewCount || items.length,
    nextCursor:data?.page?.nextCursor,
  };
}

// ---------------------------------------------------------------------------
// Browser-side Authenticated API Helpers (Same-origin /api/v1 via Next rewrite)
// ---------------------------------------------------------------------------
import { refreshClientSession } from '@/lib/auth/client-refresh';

// Parallel controls can otherwise issue competing Set-Cookie responses on first render.
// Share only a pending browser request, never retain a token across sessions or SSR users.
let pendingCsrf: Promise<string | null> | undefined;
function fetchCsrfToken(): Promise<string | null> {
  if (typeof window === 'undefined') return requestCsrfToken();
  pendingCsrf ??= requestCsrfToken().finally(() => {
    pendingCsrf = undefined;
  });
  return pendingCsrf;
}

async function requestCsrfToken(): Promise<string | null> {
  try {
    const res = await fetch('/api/v1/auth/csrf', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.token || data.csrfToken || null;
  } catch {
    return null;
  }
}

export interface ClientApiResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export interface ClientApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  skipAuthRetry?: boolean;
}

function generateIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `covie-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function clientApi<T = unknown>(
  path: string,
  options: ClientApiOptions = {}
): Promise<ClientApiResult<T>> {
  const method = options.method || 'GET';
  const baseHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers || {}),
  };

  if (options.body !== undefined) {
    baseHeaders['Content-Type'] = 'application/json';
  }

  const isAuthEndpoint = path.startsWith('/auth/');
  const isMutation = method !== 'GET';
  if (method === 'POST' && !isAuthEndpoint && !baseHeaders['Idempotency-Key']) {
    baseHeaders['Idempotency-Key'] = generateIdempotencyKey();
  }

  const executeAttempt = async (): Promise<Response> => {
    const attemptHeaders: Record<string, string> = { ...baseHeaders };
    if (isMutation) {
      const csrf = await fetchCsrfToken();
      if (csrf) {
        attemptHeaders['X-CSRF-Token'] = csrf;
      }
    }
    return fetch(`/api/v1${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      headers: attemptHeaders,
      signal: options.signal,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  try {
    let res = await executeAttempt();
    const canRetryForAuth =
      !options.skipAuthRetry &&
      !isAuthEndpoint &&
      (method !== 'POST' || Boolean(baseHeaders['Idempotency-Key']));

    if (res.status === 401 && canRetryForAuth) {
      const recovered = await refreshClientSession();
      if (recovered) {
        res = await executeAttempt();
      }
    } else if (res.status === 403 && isMutation && canRetryForAuth) {
      // Handle rotated/stale CSRF cookie cleanly on first mismatch when session is still valid.
      const peek = await res.clone().json().catch(() => null);
      const code = peek?.error?.code || peek?.code || '';
      const msg = String(peek?.error?.message || peek?.message || '');
      if (String(code).includes('CSRF') || msg.toLowerCase().includes('csrf')) {
        res = await executeAttempt();
      }
    }

    if (res.status === 204) {
      return { ok: true, status: 204, data: null };
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const errMsg = json?.error?.message || json?.message || `Yêu cầu thất bại (${res.status})`;
      return { ok: false, status: res.status, data: json, error: errMsg };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Không thể kết nối máy chủ CoVie',
    };
  }
}
