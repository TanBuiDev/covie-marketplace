'use client';

import { useStorefront } from './StorefrontContext';
import { ALL_PUBLIC_COVIE_AREA, isPublicBrowseScope } from '@/lib/covie-areas';

export function CatalogScopeReset() {
  const { activeArea, selectAreaPreset } = useStorefront();
  if (isPublicBrowseScope(activeArea)) return null;
  return (
    <button
      type="button"
      data-testid="catalog-reset-area"
      onClick={() => selectAreaPreset(ALL_PUBLIC_COVIE_AREA.id)}
      className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#047857] px-4 text-[13px] font-semibold text-[#047857] hover:bg-[#E6F3EB]"
    >
      Xem mọi khu vực tại TP.HCM
    </button>
  );
}
