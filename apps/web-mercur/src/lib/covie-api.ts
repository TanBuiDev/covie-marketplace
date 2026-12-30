import type { CatalogReadFailure } from './catalog-read';
import { CATALOG_UNAVAILABLE_IMAGE } from './catalog-media-policy';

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
  catalogType: 'PRODUCT' | 'SERVICE' | 'BOTH';
  sortOrder: number;
  children?: CovieCategory[];
}

export interface ShoppingCard extends CovieCatalogItem {
 imageId?:string;createdAt:string;inStock:boolean;reason:'SHOP'|'RELATED'|'PAIR'|'FOLLOWING'|'RECENT'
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
  inStock?: boolean;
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
  variantId?: string;
  available?: boolean;
  availableQuantity?: number | null;
  listingKind?: string;
  primaryMedia?: { id: string; contentType: string; url: string } | null;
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
  pickupEnabled?: boolean;
  sellerDeliveryEnabled?: boolean;
  serviceEnabled?: boolean;
  minimumDeliveryOrder?: number | null;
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
  if (typeof item.unitPrice?.amount === 'number') return item.unitPrice.amount;
  if (typeof item.priceSnapshot === 'number') return item.priceSnapshot;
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

/**
 * Keeps one clean canonical root taxonomy for primary navigation & Home rails,
 * excluding legacy `ui-*` test-seed duplicate roots when canonical roots exist.
 * Direct `/categories/ui-*` routes still resolve cleanly via the full list.
 */
export function getCanonicalRootCategories(categories: CovieCategory[]): CovieCategory[] {
  const canonical = categories.filter((c) => !c.slug.startsWith('ui-'));
  return canonical.length > 0 ? canonical : categories;
}

export function completionRatePercent(bps?: number | null): number | null {
  if (bps == null) return null;
  return Math.round(bps / 100);
}

/**
 * Resolves actual catalog media. Missing uploads use a neutral placeholder;
 * never substitute a photograph by product title or category.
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

  return CATALOG_UNAVAILABLE_IMAGE;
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

export interface DiscoverQuery {
  q?: string;
  type?: 'PRODUCT' | 'SERVICE';
  listingKind?: 'STANDARD' | 'RESALE';
  categoryId?: string;
  sort?: 'DISCOVERY' | 'RELEVANCE' | 'DISTANCE' | 'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST';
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
  discoveryAsOf?: string;
}

export type CatalogSort = NonNullable<DiscoverQuery['sort']>;

// Preserve explicit commercial sorts. A text query always gets a relevance-based
// default, and opting into a location still means nearest-first unless overridden.
export function resolveCatalogSort(raw: string | undefined, q: string | undefined, publicScope: boolean): CatalogSort {
  if (raw === 'PRICE_ASC' || raw === 'PRICE_DESC' || raw === 'NEWEST' || raw === 'DISTANCE') return raw;
  if (q?.trim()) return 'RELEVANCE';
  if (raw === 'DISCOVERY' || publicScope) return 'DISCOVERY';
  return 'DISTANCE';
}

export function isDiscoveryAnchor(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}

export interface CatalogPageInfo {
  discoveryAsOf?: string;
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
  failure?: CatalogReadFailure;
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
  /** GET-only opt-in for actor-independent public reads. Never omit mutation credentials. */
  anonymousRead?: boolean;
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
  const anonymous = !isMutation && options.anonymousRead === true;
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
      credentials: anonymous ? 'omit' : 'include',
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
      !anonymous &&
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
