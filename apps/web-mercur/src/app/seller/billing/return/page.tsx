'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircleSolid, ExclamationCircle } from '@medusajs/icons';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SectionRow,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface BillingSummaryPayload {
  status?: string;
  planCode?: string;
  planName?: string;
  currentPeriodEnd?: string;
}

/**
 * Preserves `/seller/billing/return` redirect landing from payment gateway
 * inside the isolated Mercur Seller shell (never fakes payment completion;
 * always reads authoritative backend subscription status).
 */
export default function SellerBillingReturnPage() {
  const { activeMerchant } = useSeller();
  const searchParams = useSearchParams();
  const statusParam = searchParams?.get('status') || '';
  const cancelParam = searchParams?.get('cancel') === 'true';
  const orderCodeParam = searchParams?.get('orderCode') || '';

  const [summary, setSummary] = useState<BillingSummaryPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    sellerApi<BillingSummaryPayload>(activeMerchant.id, '/billing/summary').then((res) => {
      if (!active) return;
      if (res.ok && res.data) setSummary(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeMerchant.id]);

  return (
    <SingleColumnPage>
      <MercurPageHeader
        title="Kết quả giao dịch gói thuê bao"
        subtitle="Trạng thái chính thức luôn được đồng bộ từ hệ thống CoVie Billing (không tin cậy tham số URL)."
      />
      <MercurContainer data-testid="seller-billing-return-card">
        <div className="flex items-center gap-3 border-b border-[var(--ms-border-base)] px-6 py-4">
          {cancelParam ? (
            <ExclamationCircle className="size-5 text-[var(--ms-fg-error)]" />
          ) : (
            <CheckCircleSolid className="size-5 text-[var(--ms-brand)]" />
          )}
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
              {cancelParam
                ? 'Giao dịch thanh toán gói đã được hủy'
                : 'Đã nhận phản hồi quay về từ cổng thanh toán'}
            </h2>
            <p className="text-[12px] text-[var(--ms-fg-subtle)]">
              Cửa hàng: {activeMerchant.name}
              {orderCodeParam ? ` · Mã tham chiếu: ${orderCodeParam}` : ''}
            </p>
          </div>
        </div>

        <div className="divide-y divide-[var(--ms-border-base)]">
          <SectionRow
            title="Tham số phản hồi"
            value={statusParam || (cancelParam ? 'CANCELLED' : 'Không có tham số trạng thái')}
          />
          <SectionRow
            title="Trạng thái thuê bao thực tế (Backend)"
            value={
              loading ? (
                'Đang đối chiếu với máy chủ...'
              ) : (
                <MercurBadge tone={summary?.status === 'ACTIVE' ? 'green' : 'neutral'}>
                  {summary?.status || 'FREE / Chưa kích hoạt'}
                </MercurBadge>
              )
            }
          />
          <SectionRow title="Gói hiện tại" value={summary?.planName || summary?.planCode || 'Cơ bản'} />
        </div>

        <div className="flex items-center gap-2 border-t border-[var(--ms-border-base)] px-6 py-4">
          <Link
            href="/seller/billing"
            className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-3.5 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
          >
            Quay về trang Gói thuê bao
          </Link>
          <Link
            href="/seller"
            className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3.5 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
          >
            Về tổng quan
          </Link>
        </div>
      </MercurContainer>
    </SingleColumnPage>
  );
}
