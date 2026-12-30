export type GeoPoint = { latitude: number; longitude: number };
export type AddressSuggestion = GeoPoint & { addressText: string };
export type AddressKind = 'Nhà riêng' | 'Văn phòng' | 'Khác';

export function validAddressPoint(point: unknown): point is GeoPoint {
  if (!point || typeof point !== 'object') return false;
  const p = point as GeoPoint;
  return typeof p.latitude === 'number' && typeof p.longitude === 'number'
    && Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
    && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;
}

export function parseAddressPoint(lat: string, lng: string): GeoPoint | null {
  if (!lat.trim() || !lng.trim()) return null;
  const point = { latitude: Number(lat), longitude: Number(lng) };
  return validAddressPoint(point) ? point : null;
}

export function composeAddressText(base: string, details: string): string {
  return [details.trim(), base.trim()].filter(Boolean).join(', ');
}

export function addressKind(label: string): AddressKind {
  return label === 'Nhà riêng' || label === 'Văn phòng' ? label : 'Khác';
}

export function readAddressSuggestions(value: unknown): AddressSuggestion[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is AddressSuggestion => validAddressPoint(entry)
    && typeof (entry as AddressSuggestion).addressText === 'string'
    && (entry as AddressSuggestion).addressText.trim().length > 0
    && (entry as AddressSuggestion).addressText.length <= 1000).slice(0, 5);
}

export function safeAddressAttribution(value: unknown): { label: string; url?: string } | null {
  if (!value || typeof value !== 'object') return null;
  const { attribution, attributionUrl } = value as {attribution?: unknown; attributionUrl?: unknown};
  if (typeof attribution !== 'string' || !attribution.trim() || attribution.length > 500) return null;
  try {
    const url = typeof attributionUrl === 'string' ? new URL(attributionUrl) : null;
    if (url?.protocol === 'https:' && !url.username && !url.password) return {label:attribution, url:url.toString()};
  } catch { /* Retain the attribution as text even if its URL is malformed. */ }
  return {label:attribution};
}
