'use client';

import React from 'react';
import { CovieMerchantSummary } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import { MercurPageHeader, SingleColumnPage } from '@/components/seller-core/page-layouts';

interface SellerWorkspaceFrameProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: (merchant: CovieMerchantSummary) => React.ReactNode;
}

/**
 * Backward-compatible Seller page wrapper backed by the persistent Mercur Vendor
 * `SellerProvider` (`apps/web-mercur/src/app/seller/layout.tsx`).
 * Eliminates local per-page merchant selection state and Storefront chrome leakage.
 */
export function SellerWorkspaceFrame({
  title,
  subtitle,
  actions,
  children,
}: SellerWorkspaceFrameProps) {
  const { activeMerchant, scopeVersion } = useSeller();

  return (
    <SingleColumnPage>
      <MercurPageHeader title={title} subtitle={subtitle} actions={actions} />
      <div key={`${activeMerchant.id}-${scopeVersion}`} className="flex flex-col gap-y-3">
        {children(activeMerchant)}
      </div>
    </SingleColumnPage>
  );
}
