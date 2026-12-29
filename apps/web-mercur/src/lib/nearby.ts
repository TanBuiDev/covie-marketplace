export type Point = { lat: number; lng: number };
export type Hit = Point & {
  id: string;
  kind: 'SHOP' | 'SERVICE' | 'PRODUCT';
  name: string;
  price?: number;
  inStock?: boolean | null;
  imageId?: string;
  merchantId: string;
  merchant: string;
  branchId: string;
  branch: string;
  address: string;
  meters: number;
  open?: boolean;
  delivers: boolean;
  suggestion: boolean;
};
export const labels = { SHOP: 'Cửa hàng', SERVICE: 'Dịch vụ', PRODUCT: 'Sản phẩm' };
export function hitAvailabilityLabel(h: Pick<Hit, 'kind' | 'inStock'>): string | null {
  if (h.inStock !== false || h.kind === 'SHOP') return null;
  return h.kind === 'SERVICE' ? 'Tạm ngưng nhận dịch vụ' : 'Tạm hết hàng';
}
export function hitUrl(h: Hit) {
  return h.kind === 'SHOP' ? '/sellers/' + h.merchantId : '/products/' + h.id + '?location=' + h.branchId;
}
export function searchHistory(user?: string | null, term?: string) {
  const key = 'covie.search.v1.' + (user || 'guest');
  try {
    if (term === '') {
      localStorage.removeItem(key);
      return [];
    }
    const stored = JSON.parse(localStorage.getItem(key) || '[]');
    const list: string[] = Array.isArray(stored)
      ? stored.filter(t => typeof t === 'string' && t.length <= 120).slice(0, 8)
      : [];
    if (!term?.trim()) return list;
    const value = term.trim().slice(0, 120);
    const next = [value, ...list.filter(t => t.toLowerCase() !== value.toLowerCase())].slice(0, 8);
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
