'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowPath, ChevronRightMini, MapPin, Plus } from '@medusajs/icons';
import { formatVnd } from '@/lib/covie-api';
import { formatLocationStatusVi } from '@/lib/order-status';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface MerchantLocationRow {
  id: string;
  name: string;
  addressText: string;
  status: string;
  pickupEnabled: boolean;
  sellerDeliveryEnabled: boolean;
  serviceEnabled: boolean;
  minimumDeliveryOrder?: number | null;
  currency?: string;
  version: number;
}

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/settings/locations/location-list-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) — S37–S43.
 */
export default function SellerLocationsPage() {
  const { activeMerchant, scopeVersion, can } = useSeller();
  const [locations, setLocations] = useState<MerchantLocationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    sellerApi<MerchantLocationRow[]>(activeMerchant.id, '/locations', {
      signal: controller.signal,
    }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(res.error || `Không thể tải danh sách chi nhánh (HTTP ${res.status})`);
        setLocations([]);
      } else {
        setError(null);
        setLocations(Array.isArray(res.data) ? res.data : []);
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  return (
    <SingleColumnPage>
      <div data-testid="seller-locations-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Chi nhánh, Phạm vi &amp; Vận chuyển"
          subtitle="Quản lý địa chỉ, giờ mở cửa, vùng tự giao nội khu, đơn tối thiểu và chính sách phí giao hàng (POL-06 · S37–S43)."
          badge={<MercurBadge tone="neutral">{locations.length} chi nhánh</MercurBadge>}
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRefreshTick((t) => t + 1);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
              >
                <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
              {can('MANAGE_LOCATIONS') && (
                <Link
                  href="/seller/locations/new"
                  data-testid="seller-location-create-btn"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
                >
                  <Plus className="size-3.5" />
                  <span>Thêm chi nhánh</span>
                </Link>
              )}
            </>
          }
        />

        {error ? (
          <MercurContainer className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">
            {error}
          </MercurContainer>
        ) : loading ? (
          <MercurContainer className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
            Đang tải danh sách chi nhánh...
          </MercurContainer>
        ) : locations.length === 0 ? (
          <MercurContainer className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
            Cửa hàng chưa có chi nhánh nào.
          </MercurContainer>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {locations.map((loc) => (
              <MercurContainer key={loc.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex size-8 items-center justify-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[var(--ms-fg-subtle)]">
                        <MapPin className="size-4" />
                      </span>
                      <div>
                        <Link
                          href={`/seller/locations/${loc.id}`}
                          data-testid={`seller-location-link-${loc.id}`}
                          className="text-[14px] font-semibold text-[var(--ms-fg-base)] hover:text-[var(--ms-fg-interactive)] hover:underline"
                        >
                          {loc.name}
                        </Link>
                        <p className="text-[12px] text-[var(--ms-fg-subtle)]">{loc.addressText}</p>
                      </div>
                    </div>
                    {(() => {
                      const locSt = formatLocationStatusVi(loc.status);
                      return <MercurBadge tone={locSt.mercurTone}>{locSt.label}</MercurBadge>;
                    })()}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {loc.pickupEnabled && <MercurBadge tone="blue">Nhận tại chỗ</MercurBadge>}
                    {loc.sellerDeliveryEnabled && <MercurBadge tone="green">Tự giao nội khu</MercurBadge>}
                    {loc.serviceEnabled && <MercurBadge tone="purple">Dịch vụ</MercurBadge>}
                    {loc.minimumDeliveryOrder != null && (
                      <MercurBadge tone="neutral">
                        Đơn tối thiểu: {formatVnd(loc.minimumDeliveryOrder)}
                      </MercurBadge>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ms-border-base)] pt-3 text-[12px]">
                  <div className="flex flex-wrap gap-3 text-[var(--ms-fg-subtle)]">
                    <Link href={`/seller/locations/${loc.id}?tab=delivery`} className="hover:text-[var(--ms-fg-base)] hover:underline">
                      Phạm vi giao
                    </Link>
                    <Link href={`/seller/locations/${loc.id}?tab=shipping`} className="hover:text-[var(--ms-fg-base)] hover:underline">
                      Phí vận chuyển
                    </Link>
                    <Link href={`/seller/locations/${loc.id}?tab=hours`} className="hover:text-[var(--ms-fg-base)] hover:underline">
                      Giờ mở cửa
                    </Link>
                  </div>
                  <Link
                    href={`/seller/locations/${loc.id}`}
                    className="inline-flex items-center gap-0.5 font-medium text-[var(--ms-fg-interactive)] hover:underline"
                  >
                    <span>Cấu hình</span>
                    <ChevronRightMini className="size-4" />
                  </Link>
                </div>
              </MercurContainer>
            ))}
          </div>
        )}
      </div>
    </SingleColumnPage>
  );
}
