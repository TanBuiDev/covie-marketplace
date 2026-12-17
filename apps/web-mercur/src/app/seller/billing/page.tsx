'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowPath, CheckCircleSolid, CreditCard } from '@medusajs/icons';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatInvoiceStatusVi } from '@/lib/order-status';
import { useSeller } from '@/components/seller-core/seller-context';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SectionRow,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface BillingPlan {
  code?: string;
  name?: string;
  description?: string;
  priceVnd?: number;
  billingCycleDays?: number;
  features?: string[];
}

interface BillingSummary {
  status?: string;
  planCode?: string;
  planName?: string;
  currentPeriodEnd?: string;
  trialEndsAt?: string;
  graceEndsAt?: string;
  autoRenew?: boolean;
  paymentEnabled?: boolean;
}

interface BillingInvoice {
  id: string;
  invoiceNumber?: string;
  status?: string;
  amountVnd?: number;
  createdAt?: string;
  paidAt?: string;
}

const BILLING_STATUS_VI: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  TRIAL: 'Đang dùng thử',
  GRACE: 'Thời gian gia hạn',
  FREE: 'Gói cơ bản',
  PAST_DUE: 'Quá hạn gia hạn',
  CANCELLED: 'Đã hủy',
  SUSPENDED: 'Tạm ngưng',
};

export default function SellerBillingPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const merchantId = activeMerchant?.id;

  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!merchantId) return;
    let active = true;
    const controller = new AbortController();

    Promise.all([
      clientApi<BillingSummary>(`/merchants/${merchantId}/billing/summary`, {
        signal: controller.signal,
      }),
      clientApi<BillingPlan[] | { items?: BillingPlan[] }>('/billing/plans', {
        signal: controller.signal,
      }),
      clientApi<BillingInvoice[] | { items?: BillingInvoice[] }>(
        `/merchants/${merchantId}/billing/invoices`,
        { signal: controller.signal }
      ),
    ]).then(([sRes, pRes, iRes]) => {
      if (!active) return;
      if (sRes.ok && sRes.data) setSummary(sRes.data);
      if (pRes.ok && pRes.data) {
        setPlans(Array.isArray(pRes.data) ? pRes.data : pRes.data.items || []);
      }
      if (iRes.ok && iRes.data) {
        setInvoices(Array.isArray(iRes.data) ? iRes.data : iRes.data.items || []);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [merchantId, scopeVersion, refreshTick]);

  if (!merchantId) return null;

  return (
    <SingleColumnPage>
      <MercurPageHeader
        title="Gói dịch vụ & Thanh toán đối tác"
        subtitle="Theo dõi gói thuê bao gian hàng, hóa đơn dịch vụ và chính sách minh bạch 0% hoa hồng bán hàng (POL-01 / POL-02)."
        actions={
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRefreshTick((t) => t + 1);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium"
            style={{
              borderColor: 'var(--ms-border-base)',
              backgroundColor: 'var(--ms-bg-base)',
              color: 'var(--ms-fg-base)',
            }}
          >
            <ArrowPath className="h-3.5 w-3.5" /> Làm mới
          </button>
        }
      />

      {/* POL-01 / POL-02 transparency banner */}
      <MercurContainer className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 text-[13px]">
            <p className="font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
              Chính sách tài chính CoVie (POL-01 &amp; POL-02)
            </p>
            <p style={{ color: 'var(--ms-fg-subtle)' }}>
              Hoa hồng sàn: <strong style={{ color: 'var(--ms-brand)' }}>0%</strong> · Phí xử lý đơn:{' '}
              <strong style={{ color: 'var(--ms-brand)' }}>0 ₫</strong> · Khách mua thanh toán trực tiếp cho
              cửa hàng (COD hoặc chuyển khoản thỏa thuận), sàn không thu hộ và không giữ tiền chi trả (payout).
            </p>
          </div>
          <MercurBadge tone="green">
            <CheckCircleSolid className="h-3 w-3" /> 0% hoa hồng
          </MercurBadge>
        </div>
      </MercurContainer>

      {loading ? (
        <MercurContainer className="p-8 text-center text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
          Đang tải thông tin gói dịch vụ đối tác...
        </MercurContainer>
      ) : (
        <>
          <MercurContainer>
            <div
              className="flex items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: 'var(--ms-border-base)' }}
            >
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4" style={{ color: 'var(--ms-brand)' }} />
                <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
                  Trạng thái gói thuê bao hiện tại
                </h2>
              </div>
              <MercurBadge tone={summary?.status === 'ACTIVE' ? 'green' : 'neutral'}>
                {BILLING_STATUS_VI[summary?.status || 'FREE'] || summary?.status || 'Gói cơ bản'}
              </MercurBadge>
            </div>
            <SectionRow
              title="Gói đang dùng"
              value={summary?.planName || summary?.planCode || 'Cơ bản / Miễn phí khởi đầu'}
            />
            <SectionRow
              title="Hạn kỳ hiện tại"
              value={
                summary?.currentPeriodEnd
                  ? new Date(summary.currentPeriodEnd).toLocaleDateString('vi-VN')
                  : 'Không giới hạn kỳ'
              }
            />
            {summary?.trialEndsAt && (
              <SectionRow
                title="Kết thúc dùng thử"
                value={new Date(summary.trialEndsAt).toLocaleDateString('vi-VN')}
              />
            )}
            <SectionRow
              title="Cổng thanh toán gói (PayOS)"
              value={
                <span style={{ color: 'var(--ms-fg-subtle)' }}>
                  {summary?.paymentEnabled
                    ? 'Đang bật (môi trường kiểm thử)'
                    : 'Đang khóa theo chính sách an toàn môi trường dev (không thu tiền thật)'}
                </span>
              }
            />
          </MercurContainer>

          {plans.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
                Biểu gói dịch vụ đối tác CoVie
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {plans.map((p, i) => {
                  const isCurrent = summary?.planCode && p.code === summary.planCode;
                  return (
                    <MercurContainer key={p.code || i} className="p-5 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[15px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
                            {p.name || p.code}
                          </h3>
                          {isCurrent && <MercurBadge tone="green">Đang dùng</MercurBadge>}
                        </div>
                        <p
                          className="mt-2 text-[22px] font-bold tabular-nums"
                          style={{ color: 'var(--ms-brand)' }}
                        >
                          {formatVnd(p.priceVnd ?? 0)}
                        </p>
                        {p.billingCycleDays && (
                          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                            Chu kỳ {p.billingCycleDays} ngày
                          </p>
                        )}
                        {p.description && (
                          <p className="mt-2 text-[12px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                            {p.description}
                          </p>
                        )}
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                        Voucher thuê bao (nếu có) được áp dụng trực tiếp khi kích hoạt gói theo chính sách phát hành.
                      </p>
                    </MercurContainer>
                  );
                })}
              </div>
            </div>
          )}

          <MercurContainer>
            <div
              className="flex items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: 'var(--ms-border-base)' }}
            >
              <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
                Lịch sử hóa đơn gói dịch vụ ({invoices.length})
              </h2>
              <Link
                href="/seller/billing/return"
                className="text-[12px] font-medium hover:underline"
                style={{ color: 'var(--ms-brand)' }}
              >
                Trang kiểm tra kết quả thanh toán gói
              </Link>
            </div>
            {invoices.length === 0 ? (
              <div className="p-6 text-center text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                Chưa có hóa đơn thuê bao nào được phát hành cho cửa hàng này.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr
                      className="border-b text-[12px]"
                      style={{
                        borderColor: 'var(--ms-border-base)',
                        color: 'var(--ms-fg-subtle)',
                      }}
                    >
                      <th className="px-5 py-2.5 font-medium">Mã hóa đơn</th>
                      <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                      <th className="px-4 py-2.5 font-medium text-right">Số tiền</th>
                      <th className="px-5 py-2.5 font-medium text-right">Ngày tạo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--ms-border-base)' }}>
                    {invoices.map((inv) => {
                      const invMeta = formatInvoiceStatusVi(inv.status);
                      return (
                      <tr key={inv.id}>
                        <td className="px-5 py-3 font-mono text-[13px]" style={{ color: 'var(--ms-fg-base)' }}>
                          {inv.invoiceNumber || inv.id.slice(0, 8)}
                        </td>
                        <td className="px-4 py-3">
                          <MercurBadge tone={invMeta.mercurTone}>
                            {invMeta.label}
                          </MercurBadge>
                        </td>
                        <td
                          className="px-4 py-3 text-right font-medium tabular-nums"
                          style={{ color: 'var(--ms-fg-base)' }}
                        >
                          {formatVnd(inv.amountVnd ?? 0)}
                        </td>
                        <td className="px-5 py-3 text-right text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                          {inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('vi-VN') : '—'}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </MercurContainer>
        </>
      )}
    </SingleColumnPage>
  );
}
