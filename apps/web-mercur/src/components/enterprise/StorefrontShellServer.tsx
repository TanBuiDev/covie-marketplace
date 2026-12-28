import {ShoppingAlerts} from '@/components/buyer/shopping-alerts'
import React from 'react';
import { cookies } from 'next/headers';
import { getCanonicalRootCategories } from '@/lib/covie-api';
import { fetchCategoryTree, fetchLocationAreas } from '@/lib/covie-server-api';
import { COVIE_AREA_COOKIE, resolveAreaPreset } from '@/lib/covie-areas';
import { StorefrontProvider } from './StorefrontContext';
import { CatalogReadRecovery } from './CatalogReadRecovery';
import { EnterpriseHeader } from './EnterpriseHeader';
import { EnterpriseFooter } from './EnterpriseFooter';
import { CartDrawer } from './CartDrawer';

/**
 * Server-side Storefront shell wrapper (AD-03).
 * Used strictly by `(storefront)/layout.tsx` (and Seller until Phase 02 Vendor shell),
 * ensuring `/admin/**` never fetches Storefront categories, location areas, or CMS blocks.
 */
export async function StorefrontShellServer({ children }: { children: React.ReactNode }) {
  const [cookieStore, taxonomy, locations] = await Promise.all([
    cookies(),
    fetchCategoryTree(),
    fetchLocationAreas(),
  ]);
  const canonicalCategories = getCanonicalRootCategories(taxonomy.ok ? taxonomy.data : []);
  const initialArea = resolveAreaPreset(cookieStore.get(COVIE_AREA_COOKIE)?.value);

  return (
    <StorefrontProvider initialAreaId={initialArea.id}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#047857] focus:px-4 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Bỏ qua điều hướng
      </a>

      <div id="covie-app-shell">
        <EnterpriseHeader categories={canonicalCategories} locations={locations} />
        {!taxonomy.ok && <CatalogReadRecovery compact title="Tạm thời chưa tải được menu danh mục" failure={taxonomy.failure} />}
        <ShoppingAlerts/>
        <div className="min-h-[65vh]">{children}</div>
        <EnterpriseFooter />
      </div>

      {/* CartDrawer sits outside #covie-app-shell so inert cleanly shields background tree */}
      <CartDrawer />
    </StorefrontProvider>
  );
}
