'use client';

import { clientApi, type ClientApiOptions, type ClientApiResult } from '@/lib/covie-api';

/**
 * Merchant-scoped API client adapter for Seller Center (Phase 02).
 * Always prefixes `/merchants/{merchantId}` and passes `AbortSignal` cleanly
 * so rapid merchant switching cancels or ignores stale in-flight responses.
 */
export async function sellerApi<T = unknown>(
  merchantId: string,
  subPath: string,
  options: ClientApiOptions & { idempotencyKey?: string } = {}
): Promise<ClientApiResult<T>> {
  const normalized = subPath.startsWith('/') ? subPath : `/${subPath}`;
  const path = `/merchants/${encodeURIComponent(merchantId)}${normalized}`;
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }
  return clientApi<T>(path, {
    method: options.method,
    body: options.body,
    headers,
    signal: options.signal,
  });
}

/**
 * Extracts a reliable item list and total count from CoVie Spring Boot endpoints.
 * Distinguishes true server-provided `total` / `totalElements` from bounded sample counts
 * so Seller KPIs never misrepresent a capped `limit=20` page as an exact total.
 */
export interface SellerListEnvelope<T> {
  items: T[];
  total: number | null;
  hasMore: boolean;
  isExactTotal: boolean;
}

export function normalizeSellerList<T>(
  raw: unknown,
  requestedLimit?: number
): SellerListEnvelope<T> {
  if (Array.isArray(raw)) {
    return {
      items: raw as T[],
      total: raw.length,
      hasMore: false,
      isExactTotal: true,
    };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const items = Array.isArray(obj.items)
      ? (obj.items as T[])
      : Array.isArray(obj.content)
        ? (obj.content as T[])
        : [];
    const exactTotal =
      typeof obj.totalElements === 'number'
        ? obj.totalElements
        : typeof obj.total === 'number'
          ? obj.total
          : typeof obj.totalCount === 'number'
            ? obj.totalCount
            : null;
    const hasMore =
      typeof obj.hasMore === 'boolean'
        ? obj.hasMore
        : Boolean(obj.nextCursor) ||
          (exactTotal !== null
            ? items.length < exactTotal
            : Boolean(requestedLimit && items.length >= requestedLimit));

    return {
      items,
      total: exactTotal,
      hasMore,
      isExactTotal: exactTotal !== null || !hasMore,
    };
  }
  return { items: [], total: 0, hasMore: false, isExactTotal: true };
}
