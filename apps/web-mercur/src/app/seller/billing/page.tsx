'use client';

import React, { useEffect, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { clientApi, CovieMerchantSummary, formatVnd } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

interface BillingPlan {
  code?: string;
  name?: string;
  priceVnd?: number;
  billingCycleDays?: number;
}

interface BillingSummary {
  status?: string;
  planCode?: string;
  currentPeriodEnd?: string;
}

function SellerBillingContent({ merchant }: { merchant: CovieMerchantSummary }) {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<BillingSummary>(`/merchants/${merchant.id}/billing/summary`),
      clientApi<BillingPlan[] | { items?: BillingPlan[] }>('/billing/plans'),
    ]).then(([sRes, pRes]) => {
      if (!active) return;
      if (sRes.ok && sRes.data) setSummary(sRes.data);
      if (pRes.ok && pRes.data) {
        setPlans(Array.isArray(pRes.data) ? pRes.data : pRes.data.items || []);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [merchant.id]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DEDAD1] bg-white p-10 text-center text-[14px] text-[#555C54]">
        Đang tải thông tin gói dịch vụ đối tác...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#DEDAD1] bg-white p-6">
        <div className="flex items-center gap-2 text-[16px] font-bold text-[#252824]">
          <CreditCard className="h-5 w-5 text-[#047857]" aria-hidden="true" />
          <span>Trạng thái gói hiện tại</span>
        </div>
        <p className="mt-2 text-[14px] text-[#555C54]">
          Gói đang sử dụng:{' '}
          <strong className="text-[#047857]">{summary?.planCode || 'Cơ bản / Miễn phí khởi đầu'}</strong>
          {summary?.status ? ` · Trạng thái: ${summary.status}` : ''}
        </p>
      </div>

      {plans.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((p, i) => (
            <div key={p.code || i} className="rounded-2xl border border-[#DEDAD1] bg-white p-5">
              <h3 className="text-[16px] font-bold text-[#252824]">{p.name || p.code}</h3>
              <p className="mt-2 text-[22px] font-bold tabular-nums text-[#047857]">
                {formatVnd(p.priceVnd)}
              </p>
              {p.billingCycleDays && (
                <p className="mt-1 text-[12px] text-[#555C54]">Chu kỳ {p.billingCycleDays} ngày</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SellerBillingPage() {
  return (
    <SellerWorkspaceFrame
      title="Gói dịch vụ & Thanh toán đối tác"
      subtitle="Theo dõi trạng thái gói gian hàng và biểu phí công khai từ CoVie."
    >
      {(merchant) => <SellerBillingContent merchant={merchant} />}
    </SellerWorkspaceFrame>
  );
}
