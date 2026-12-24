export interface CovieAreaPreset {
  id: string;
  label: string;
  shortLabel: string;
  lat: number;
  lng: number;
  inCoverage: boolean;
}

export const COVIE_AREA_COOKIE = 'covie_area';

export const COVIE_AREA_PRESETS: CovieAreaPreset[] = [
  {
    id: 'hcm-center',
    label: 'TP. Hồ Chí Minh',
    shortLabel: 'TP. Hồ Chí Minh',
    lat: 10.8012,
    lng: 106.7145,
    inCoverage: true,
  },
  {
    id: 'vinhomes-grand-park',
    label: 'Vinhomes Grand Park · TP. Thủ Đức',
    shortLabel: 'Vinhomes Grand Park',
    lat: 10.8412,
    lng: 106.8286,
    inCoverage: true,
  },
  {
    id: 'q7-phu-my-hung',
    label: 'Quận 7 · Phú Mỹ Hưng',
    shortLabel: 'Quận 7',
    lat: 10.7295,
    lng: 106.7219,
    inCoverage: true,
  },
  {
    id: 'binh-thanh',
    label: 'Quận Bình Thạnh',
    shortLabel: 'Bình Thạnh',
    lat: 10.8105,
    lng: 106.7091,
    inCoverage: true,
  },
  {
    id: 'other-out-of-coverage',
    label: 'Khu vực khác (chưa mở phủ sóng)',
    shortLabel: 'Khu vực khác',
    lat: 10.8012,
    lng: 106.7145,
    inCoverage: false,
  },
];

// The catalogue is public, geographically served through the existing 50 km
// HCM discovery endpoint. This is a browse scope, not the visitor's location.
export const ALL_PUBLIC_COVIE_AREA: CovieAreaPreset = {
  ...COVIE_AREA_PRESETS[0],
  id: 'all-public-hcm',
  label: 'Mọi khu vực tại TP.HCM',
  shortLabel: 'Mọi khu vực',
};

export const COVIE_DISCOVERY_AREA_PRESETS = [ALL_PUBLIC_COVIE_AREA, ...COVIE_AREA_PRESETS];
export const DEFAULT_COVIE_AREA = ALL_PUBLIC_COVIE_AREA;
export const PUBLIC_BROWSE_RADIUS_METERS = 50000;
export const NEARBY_RADIUS_METERS = 20000;

export function isPublicBrowseScope(area: CovieAreaPreset): boolean {
  return area.id === ALL_PUBLIC_COVIE_AREA.id;
}

export function discoveryAreaLabel(area: CovieAreaPreset): string {
  return area.inCoverage ? area.label : 'Gợi ý tại TP.HCM (ngoài vùng phục vụ)';
}

export function areaFallbackNotice(area: CovieAreaPreset): string | null {
  return area.inCoverage ? null : 'Khu vực này chưa có cửa hàng phủ sóng. Đây là gợi ý công khai tại TP.HCM, không phải mặt hàng đang phục vụ khu vực bạn chọn.';
}

export function resolveAreaPreset(idOrLabel?: string | null): CovieAreaPreset {
  if (!idOrLabel) return DEFAULT_COVIE_AREA;
  const normalized = idOrLabel.trim().toLowerCase();
  return (
    COVIE_DISCOVERY_AREA_PRESETS.find(
      (a) =>
        a.id === normalized ||
        a.label.toLowerCase() === normalized ||
        a.shortLabel.toLowerCase() === normalized
    ) || DEFAULT_COVIE_AREA
  );
}
