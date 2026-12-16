'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { clientApi, CovieMerchantSummary, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi, getOrderStatusBadgeClass } from '@/lib/order-status';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

interface MerchantOrderRow {
  id: string;
  orderCode?: string;
  status: string;
  type?: string;
  buyer?: { displayName?: string };
  pricing?: { total?: number | null; knownTotal?: number; subtotal?: number };
  createdAt?: string;
}

function SellerOrdersContent({ merchant }: { merchant: CovieMerchantSummary }) {
  const [orders, setOrders] = useState<MerchantOrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clientApi<{ items?: MerchantOrderRow[] }>(`/merchants/${merchant.id}/orders?limit=30`).then(
      (res) => {
        if (!active) return;
        setOrders(res.data?.items || []);
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, [merchant.id]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
        Đang tải danh sách đơn hàng cửa hàng...
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
        Cửa hàng chưa có đơn hàng nào.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
            <tr>
              <th className="px-5 py-3.5">Mã đơn</th>
              <th className="px-5 py-3.5">Khách hàng</th>
              <th className="px-5 py-3.5">Trạng thái</th>
              <th className="px-5 py-3.5 text-right">Tổng tiền</th>
              <th className="px-5 py-3.5 text-right">Chi tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-[#F8FAFC]">
                <td className="px-5 py-4 font-bold text-[#0F172A]">
                  #{o.orderCode || o.id.slice(0, 8)}
                </td>
                <td className="px-5 py-4 text-[#475569]">
                  {o.buyer?.displayName || 'Khách hàng CoVie'}
                </td>
                <td className="px-5 py-4">
                  <span
                    data-status={o.status}
                    className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getOrderStatusBadgeClass(o.status)}`}
                  >
                    {formatOrderStatusVi(o.status)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-right font-bold tabular-nums text-[#0F172A]">
                  {formatVnd(o.pricing?.total ?? o.pricing?.knownTotal ?? o.pricing?.subtotal)}
                </td>
                <td className="px-5 py-4 text-right">
                  <Link
                    href={`/orders/${o.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
                  >
                    <span>Xử lý</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function SellerOrdersPage() {
  return (
    <SellerWorkspaceFrame
      title="Quản lý đơn hàng"
      subtitle="Xác nhận, chuẩn bị giao hàng hoặc hoàn tất dịch vụ theo trạng thái thực từ hệ thống."
    >
      {(merchant) => <SellerOrdersContent merchant={merchant} />}
    </SellerWorkspaceFrame>
  );
}
