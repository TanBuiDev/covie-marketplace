'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import type { CovieCategory, CovieLocationArea } from '@/lib/covie-api';
import { EnterpriseHeader } from './EnterpriseHeader';
import { EnterpriseFooter } from './EnterpriseFooter';
import { CartDrawer } from './CartDrawer';

/**
 * Isolates /admin/** completely from Storefront chrome (EnterpriseHeader,
 * EnterpriseFooter, CartDrawer, and storefront wrapper) so CoVie Admin Console
 * runs as an independent full-viewport OrbynAdmin shell while preserving 100%
 * of Storefront, Buyer, Auth, and Seller routes untouched.
 */
export function AppChromeGate({
  categories,
  locations,
  children,
}: {
  categories: CovieCategory[];
  locations: CovieLocationArea[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isAdminRoute = pathname === '/admin' || pathname?.startsWith('/admin/');

  if (isAdminRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#047857] focus:px-4 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Bỏ qua điều hướng
      </a>

      <div id="covie-app-shell">
        <EnterpriseHeader categories={categories} locations={locations} />
        <div className="min-h-[65vh]">{children}</div>
        <EnterpriseFooter />
      </div>

      {/* CartDrawer sits outside #covie-app-shell so inert cleanly shields background tree */}
      <CartDrawer />
    </>
  );
}
