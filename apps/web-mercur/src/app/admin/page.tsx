'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardList, ShieldAlert, Store, Users } from 'lucide-react';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi, getOrderStatusBadgeClass } from '@/lib/order-status';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

interface OverviewStats {
  totalUsers?: number;
  totalMerchants?: number;
  activeMerchants?: number;
  ordersCount?: number;
  gmvVnd?: number;
  openModerationCases?: number;
  activeNeeds?: number;
  recentOrders?: Array<{
    id: string;
    orderCode?: string;
    status?: string;
    amountVnd?: number;
    merchantName?: string;
    createdAt?: string;
  }>;
}

export default function AdminDashboardPage() {
  const { isAdmin } = useStorefront();
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    clientApi<OverviewStats>('/admin/analytics/overview').then((res) => {
      if (!active) return;
      if (res.ok && res.data) setStats(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const kpis = [
    {
      label: 'Người dùng hệ thống',
      value: stats?.totalUsers,
      href: '/admin/users',
      icon: <Users className="h-5 w-5 text-[#059669]" />,
    },
    {
      label: 'Cửa hàng đối tác',
      value: stats?.totalMerchants,
      href: '/admin/merchants',
      icon: <Store className="h-5 w-5 text-[#059669]" />,
    },
    {
      label: 'Đơn hàng (30 ngày)',
      value: stats?.ordersCount,
      href: '/admin/orders',
      icon: <ClipboardList className="h-5 w-5 text-[#059669]" />,
    },
    {
      label: 'Hồ sơ chờ kiểm duyệt',
      value: stats?.openModerationCases,
      href: '/admin/moderation',
      icon: <ShieldAlert className="h-5 w-5 text-[#B45309]" />,
    },
  ];

  return (
    <AdminWorkspaceFrame
      title="Tổng quan vận hành CoVie"
      subtitle="Số liệu trực tiếp từ hệ thống quản trị CoVie (30 ngày gần nhất)."
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className="group rounded-2xl border border-[#E2E8F0] bg-white p-5 transition-colors hover:border-[#6EE7B7]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#475569]">{k.label}</span>
              {k.icon}
            </div>
            <div className="mt-3 text-[28px] font-bold tabular-nums text-[#0F172A]">
              {loading ? '—' : typeof k.value === 'number' ? k.value : 'Xem'}
            </div>
            <div className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#047857] group-hover:underline">
              <span>Quản lý</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </Link>
        ))}
      </div>

      {!loading && stats && (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <p className="text-[13px] font-medium text-[#475569]">Tổng giá trị giao dịch (GMV 30 ngày)</p>
            <p className="mt-2 text-[24px] font-bold tabular-nums text-[#047857]">
              {formatVnd(stats.gmvVnd ?? 0)}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Cửa hàng hoạt động: {stats.activeMerchants ?? 0} · Nhu cầu đang mở: {stats.activeNeeds ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#0F172A]">Đơn hàng gần đây</h2>
              <Link href="/admin/orders" className="text-[12px] font-semibold text-[#047857] hover:underline">
                Xem tất cả
              </Link>
            </div>
            {stats.recentOrders && stats.recentOrders.length > 0 ? (
              <div className="mt-3 divide-y divide-[#F1F5F9]" data-testid="admin-recent-orders">
                {stats.recentOrders.slice(0, 4).map((o) => (
                  <div
                    key={o.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 py-2.5 text-[13px]"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/orders/${o.id}`}
                        className="font-semibold text-[#0F172A] hover:text-[#047857] hover:underline"
                      >
                        {o.orderCode || o.id.slice(0, 8)}
                      </Link>
                      {o.merchantName && (
                        <p className="mt-0.5 break-words text-[12px] text-[#64748B]">
                          {o.merchantName}
                        </p>
                      )}
                    </div>
                    <span
                      data-status={o.status}
                      className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getOrderStatusBadgeClass(o.status)}`}
                    >
                      {formatOrderStatusVi(o.status)}
                    </span>
                    <span className="min-w-[96px] shrink-0 whitespace-nowrap text-right font-bold tabular-nums text-[#0F172A]">
                      {formatVnd(o.amountVnd ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-[#64748B]">Chưa có đơn hàng gần đây.</p>
            )}
          </div>
        </div>
      )}
    </AdminWorkspaceFrame>
  );
}
