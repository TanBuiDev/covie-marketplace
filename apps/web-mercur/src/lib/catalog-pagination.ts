// Divisible by both the two- and four-column product grids.
export const CATALOG_PAGE_SIZE = 24;

type SearchParams = Record<string, string | string[] | undefined>;

export function requestedCatalogPage(raw?: string): number {
  if (!raw || !/^[1-9]\d*$/.test(raw)) return 1;
  const number = Number(raw);
  // Matches the signed 32-bit page parameter in the API.
  return Number.isSafeInteger(number) ? Math.min(number, 2147483647) : 1;
}

export function catalogPageHref(path: string, query: string | SearchParams, page: number): string {
  const params = new URLSearchParams(typeof query === 'string' ? query : undefined);
  if (typeof query !== 'string') {
    for (const [key, value] of Object.entries(query)) {
      if (Array.isArray(value)) value.forEach(v => params.append(key, v));
      else if (value !== undefined) params.set(key, value);
    }
  }
  params.delete('cursor');
  if (page > 1) params.set('page', String(page)); else params.delete('page');
  return path + (params.size ? '?' + params.toString() : '');
}

export function needsCatalogRedirect(query: SearchParams, page: number): boolean {
  return query.cursor !== undefined || query.page !== (page > 1 ? String(page) : undefined);
}

// Up to seven slots regardless of the number of records. A gap of one is
// shown as a number; only genuinely omitted ranges are represented by dots.
export function catalogPageTokens(current: number, total: number): Array<number | 'left' | 'right'> {
  if (total <= 1) return total === 1 ? [1] : [];
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, 'right', total];
  if (current >= total - 3) return [1, 'left', total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'left', current - 1, current, current + 1, 'right', total];
}
