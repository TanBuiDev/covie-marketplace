'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi, getOrderStatusBadgeClass } from '@/lib/order-status';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

interface AdminOrderRow {
  id: string;
  orderCode?: string;
  status?: string;
  pricing?: { total?: number | null; knownTotal?: number; subtotal?: number };
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clientApi<{ items?: AdminOrderRow[] } | AdminOrderRow[]>('/admin/orders?limit=40').then(
      (res) => {
        if (!active) return;
        setOrders(Array.isArray(res.data) ? res.data : res.data?.items || []);
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminWorkspaceFrame title="Đơn hàng toàn sàn" subtitle="Giám sát trạng thái và giá trị đơn hàng trên CoVie.">
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải danh sách đơn hàng...
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-5 py-3.5">Mã đơn</th>
                  <th className="px-5 py-3.5">Trạng thái</th>
                  <th className="px-5 py-3.5 text-right">Tổng tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5 font-bold text-[#0F172A]">
                      <Link href={`/orders/${o.id}`} className="hover:text-[#047857] hover:underline">
                        #{o.orderCode || o.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        data-status={o.status}
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getOrderStatusBadgeClass(o.status)}`}
                      >
                        {formatOrderStatusVi(o.status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-bold tabular-nums text-[#0F172A]">
                      {formatVnd(o.pricing?.total ?? o.pricing?.knownTotal ?? o.pricing?.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminWorkspaceFrame>
  );
}
