import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { isIP } from 'node:net';
import {
  getApiBase, DEFAULT_LOCATION, isDiscoveryAnchor,
  type CovieCatalogItem, type CovieCategory, type CovieItemDetail,
  type CatalogItemsPage, type CatalogPageInfo, type DiscoverQuery,
  type CovieLocationArea, type CovieMerchant, type CoviePublicStorefrontCms,
  type CovieReview, type ItemRatingSummary, type ShoppingCard,
} from './covie-api';
import { fetchPublicRead, malformedRead, type CatalogReadFailure, type CatalogReadResult } from './catalog-read';

/** Default-off. Only the known edge may set X-Forwarded-For, after overwriting
 * any client-supplied forwarding headers. Next and the internal API must be
 * private listeners. Do not enable in other deployments or expose Next.
 */
export function trustedEdgeIp(value: string | null, optedIn: boolean): string | undefined {
  if (!optedIn || !value) return undefined;
  const literal = value.trim();
  if (!literal || /[%,\s\[\]]/.test(literal) || isIP(literal) === 0) return undefined;
  return literal;
}
const requestEdgeIp = cache(async () => {
  // Env deliberately not NEXT_PUBLIC. Off before touching request APIs, also
  // handles jobs/builds and routes outside the verified deployment.
  if (process.env.COVIE_TRUST_EDGE_FORWARDED_IP !== 'true') return undefined;
  try {
    return trustedEdgeIp((await headers()).get('x-forwarded-for'), true);
  } catch {
    return undefined;
  }
});

export async function fetchSuggestions(id: string): Promise<ShoppingCard[]> {
  const rows = await serverGet<ShoppingCard[]>('/catalog/items/' + encodeURIComponent(id) + '/suggestions');
  if (!Array.isArray(rows)) return [];
  // A staggered rollout may still return legacy PAIR suggestions (mixed
  // provenance). Only display the two factual relationships, never the
  // current item or the same item in multiple shelves.
  const seen = new Set([id]);
  const remaining = { SHOP: 4, RELATED: 4 };
  return rows.filter(row => {
    if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' ||
        (row.reason !== 'SHOP' && row.reason !== 'RELATED') || seen.has(row.id) || !remaining[row.reason]) return false;
    seen.add(row.id);
    remaining[row.reason]--;
    return true;
  });
}

export async function fetchPublicStorefrontCms(): Promise<CoviePublicStorefrontCms | null> {
  return serverGet<CoviePublicStorefrontCms>('/storefront/cms');
}


export async function fetchRatingsForItems(
  itemIds: string[]
): Promise<Record<string, ItemRatingSummary>> {
  const uniqueIds = [...new Set(itemIds.filter(Boolean))];
  const summaries: Record<string, ItemRatingSummary> = {};
  // Sequential bounded batches avoid burst amplification and never fall back
  // to N per-item requests. Unknown/unavailable summaries remain absent.
  for (let offset = 0; offset < uniqueIds.length; offset += 50) {
    const batch = uniqueIds.slice(offset, offset + 50);
    const params = new URLSearchParams({ itemIds: batch.join(',') });
    const result = await serverRead<Record<string, ItemRatingSummary>>('/catalog/items/ratings?' + params, false);
    if (!result.ok) break;
    if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) break;
    for (const id of batch) {
      const summary = Object.hasOwn(result.data, id) ? result.data[id] : undefined;
      if (summary && Number.isSafeInteger(summary.reviewCount) && summary.reviewCount >= 0 &&
          Number.isFinite(summary.averageRating) && summary.averageRating >= 0 && summary.averageRating <= 5) {
        summaries[id] = { reviewCount: summary.reviewCount, averageRating: summary.averageRating };
      }
    }
  }
  return summaries;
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


// ---------------------------------------------------------------------------
// Server-side Public Catalog & Taxonomy Fetchers
// ---------------------------------------------------------------------------
// React cache is request-local on the server. Identical shell, metadata and
// page reads share their result including a bounded retry; no cross-request
// product/stock/promotional/area data cache.
const cachedServerRead = cache((path: string, retryTransient: boolean, edgeIp: string | undefined) =>
  fetchPublicRead<unknown>(() => fetch(`${getApiBase(true)}${path}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json', ...(edgeIp ? { 'X-Forwarded-For': edgeIp } : {}) },
    signal: AbortSignal.timeout(8000),
  }), retryTransient)
);
async function serverRead<T>(path: string, retryTransient = false): Promise<CatalogReadResult<T>> {
  const edgeIp = await requestEdgeIp();
  return cachedServerRead(path, retryTransient, edgeIp) as Promise<CatalogReadResult<T>>;
}
async function serverGet<T>(path: string, retryTransient = false): Promise<T | null> {
  const result = await serverRead<T>(path, retryTransient);
  return result.ok ? result.data : null;
}

const validCategory = (value: unknown): value is CovieCategory => {
  if (!value || typeof value !== 'object') return false;
  const category = value as CovieCategory;
  return typeof category.id === 'string' && typeof category.slug === 'string' &&
    typeof category.name === 'string' && ['PRODUCT', 'SERVICE', 'BOTH'].includes(category.catalogType);
};
export async function fetchCategoryTree(): Promise<CatalogReadResult<CovieCategory[]>> {
  const result = await serverRead<CovieCategory[]>('/categories/tree', true);
  if (!result.ok) return result;
  if (!Array.isArray(result.data) || !result.data.every(cat => validCategory(cat) &&
      Array.isArray(cat.children) && cat.children.every(validCategory))) {
    return { ok: false, failure: malformedRead };
  }
  return result;
}
export async function fetchCategoriesWithChildren(): Promise<CovieCategory[]> {
  const result = await fetchCategoryTree();
  return result.ok ? result.data : [];
}

export async function fetchLocationAreas(): Promise<CovieLocationArea[]> {
  const result = await serverRead<CovieLocationArea[]>('/location-areas/browse');
  return result.ok && Array.isArray(result.data) ? result.data : [];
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
  if (query.sort === 'DISCOVERY' && isDiscoveryAnchor(query.discoveryAsOf)) params.set('discoveryAsOf', query.discoveryAsOf);
  if (query.minPrice != null) params.set('minPrice', String(query.minPrice));
  if (query.maxPrice != null) params.set('maxPrice', String(query.maxPrice));
  if (query.pickup) params.set('pickup', 'true');
  if (query.openNow) params.set('openNow', 'true');

  const path = `/catalog/items?${params.toString()}`;
  // Every numbered GET can retry one transient response without altering its
  // filters, page or scope; cursor-based legacy callers avoid automatic retry.
  type ApiPage = Partial<CatalogPageInfo> & { items?: CovieCatalogItem[]; hasMore?: boolean; nextCursor?: string | null };
  const result = await serverRead<{ page?: ApiPage }>(path, !query.cursor);
  const page = result.ok ? result.data?.page : undefined;
  let pagination: CatalogPageInfo | undefined;
  if (query.page != null && page) {
    const { pageNumber, pageSize, totalItems, totalPages } = page;
    if (typeof pageNumber === 'number' && Number.isSafeInteger(pageNumber) && pageNumber >= 1 &&
        typeof pageSize === 'number' && Number.isSafeInteger(pageSize) && pageSize >= 1 &&
        typeof totalItems === 'number' && Number.isSafeInteger(totalItems) && totalItems >= 0 &&
        typeof totalPages === 'number' && totalPages === Math.ceil(totalItems / pageSize) &&
        pageNumber <= Math.max(1, totalPages) &&
        (query.sort !== 'DISCOVERY' || isDiscoveryAnchor(page.discoveryAsOf))) {
      pagination = { pageNumber, pageSize, totalItems, totalPages, ...(query.sort === 'DISCOVERY' ? { discoveryAsOf: page.discoveryAsOf } : {}) };
    }
  }
  // Do not invent a last page or silently render page one if the API is stale.
  const unavailable = !Array.isArray(page?.items) || !page.items.every(item => item && typeof item.id === 'string' && typeof item.name === 'string' && ['PRODUCT', 'SERVICE'].includes(item.type)) || (query.page != null && !pagination);
  return {
    items: unavailable ? [] : page?.items ?? [],
    hasMore: !unavailable && Boolean(page?.hasMore),
    nextCursor: unavailable ? null : page?.nextCursor ?? null,
    unavailable,
    failure: unavailable ? (result.ok ? malformedRead : result.failure) : undefined,
    pagination,
  };
}

export async function fetchCatalogItemDetailResult(
  itemId: string,
  lat: number = DEFAULT_LOCATION.lat,
  lng: number = DEFAULT_LOCATION.lng,
  locationId?: string,
): Promise<CatalogReadResult<CovieItemDetail>> {
  if (!itemId) return { ok: false, failure: { status: 404, kind: 'not-found' } };
  const result = await serverRead<CovieItemDetail>(
    `/catalog/items/${encodeURIComponent(itemId)}?` + (locationId ? 'locationId=' + encodeURIComponent(locationId) : `lat=${lat}&lng=${lng}`),
    true
  );
  if (result.ok && (!result.data || typeof result.data.id !== 'string' || typeof result.data.name !== 'string' || !Array.isArray(result.data.variants) || !result.data.variants.every(v => v && typeof v.id === 'string' && typeof v.name === 'string'))) {
    return { ok: false, failure: malformedRead };
  }
  return result;
}
export async function fetchCatalogItemDetail(
  itemId: string, lat?: number, lng?: number, locationId?: string
): Promise<CovieItemDetail | null> {
  const result = await fetchCatalogItemDetailResult(itemId, lat, lng, locationId);
  return result.ok ? result.data : null;
}

export async function fetchItemReviews(itemId: string): Promise<{
  items: CovieReview[];
  averageRating: number;
  reviewCount: number;
  failure?: CatalogReadFailure;
}> {
  const result = await serverRead<{
    items?: CovieReview[];
    rating?: { averageRating?: number; reviewCount?: number };
  }>(`/catalog/items/${encodeURIComponent(itemId)}/reviews`);
  if (!result.ok) return { items: [], reviewCount: 0, averageRating: 0, failure: result.failure };
  const data = result.data;
  if (!Array.isArray(data?.items)) return { items: [], reviewCount: 0, averageRating: 0, failure: malformedRead };
  const items = data.items;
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

export async function fetchMerchantProfileResult(merchantId: string): Promise<CatalogReadResult<CovieMerchant>> {
  const result = await serverRead<CovieMerchant>(`/catalog/merchants/${encodeURIComponent(merchantId)}`, true);
  if (result.ok && (!result.data || typeof result.data.id !== 'string' || typeof result.data.name !== 'string')) {
    return { ok: false, failure: malformedRead };
  }
  return result;
}
export async function fetchMerchantProfile(merchantId: string): Promise<CovieMerchant | null> {
  const result = await fetchMerchantProfileResult(merchantId);
  return result.ok ? result.data : null;
}

export async function fetchMerchantItems(merchantId: string): Promise<{
  items: CovieCatalogItem[];
  nextCursor?: string;
  failure?: CatalogReadFailure;
}> {
  const result = await serverRead<{ page?: { items?: CovieCatalogItem[]; nextCursor?: string }; items?: CovieCatalogItem[] }>(
    `/catalog/merchants/${encodeURIComponent(merchantId)}/items?limit=24`, true
  );
  if (!result.ok) return { items: [], failure: result.failure };
  const items = result.data?.page?.items ?? result.data?.items;
  if (!Array.isArray(items)) return { items: [], failure: malformedRead };
  return { items, nextCursor: result.data.page?.nextCursor };
}

export async function fetchMerchantReviews(merchantId: string): Promise<{
  nextCursor?:string;
  items: CovieReview[];
  averageRating: number;
  reviewCount: number;
  failure?: CatalogReadFailure;
}> {
  const result = await serverRead<{
    items?: CovieReview[];
    page?: {nextCursor?:string};
    rating?: { averageRating?: number; reviewCount?: number };
  }>(`/merchants/${encodeURIComponent(merchantId)}/reviews`);
  if (!result.ok) return { items: [], reviewCount: 0, averageRating: 0, failure: result.failure };
  const data = result.data;
  if (!Array.isArray(data?.items)) return { items: [], reviewCount: 0, averageRating: 0, failure: malformedRead };
  const items = data.items;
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
