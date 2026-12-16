'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronRight, ClipboardList, Package } from 'lucide-react';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi, getOrderStatusBadgeClass } from '@/lib/order-status';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

interface OrderSummary {
  id: string;
  orderCode?: string;
  type?: string;
  status: string;
  merchant?: { name?: string };
  merchantName?: string;
  pricing?: {
    subtotal?: number;
    shippingFee?: number | null;
    total?: number | null;
    knownTotal?: number;
  };
  total?: { amount: number };
  totalAmount?: number;
  createdAt?: string;
}

const STATUS_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ xác nhận' },
  { key: 'ACTIVE', label: 'Đang xử lý' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
  { key: 'CANCELLED', label: 'Đã hủy' },
];

export default function OrdersPage() {
  const { user, isAuthLoading } = useStorefront();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loadedForUserKey, setLoadedForUserKey] = useState<string | null>(null);
  const currentUserKey = user ? user.id ?? user.email ?? 'signed-in' : null;

  useEffect(() => {
    if (!currentUserKey) return;
    let active = true;
    clientApi<{ items?: OrderSummary[]; orders?: OrderSummary[] }>('/me/orders?limit=30').then(
      (res) => {
        if (!active) return;
        if (res.ok && res.data) {
          setOrders(res.data.items || res.data.orders || []);
        }
        setLoadedForUserKey(currentUserKey);
      }
    );
    return () => {
      active = false;
    };
  }, [currentUserKey]);

  const loading = Boolean(currentUserKey) && loadedForUserKey !== currentUserKey;

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return orders;
    if (statusFilter === 'PENDING') {
      return orders.filter((o) => o.status.includes('PENDING'));
    }
    if (statusFilter === 'COMPLETED') {
      return orders.filter((o) => o.status.includes('COMPLETED') || o.status.includes('RECEIVED'));
    }
    if (statusFilter === 'CANCELLED') {
      return orders.filter((o) => o.status.includes('CANCEL') || o.status.includes('REJECT'));
    }
    return orders.filter(
      (o) =>
        !o.status.includes('PENDING') &&
        !o.status.includes('COMPLETED') &&
        !o.status.includes('CANCEL') &&
        !o.status.includes('REJECT')
    );
  }, [orders, statusFilter]);

  return (
    <main id="main-content" className="mercur-container py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.025em] text-[#0F172A]">
            Đơn hàng của tôi
          </h1>
          <p className="mt-1 text-[14px] text-[#475569]">
            Theo dõi trạng thái xử lý, giao nhận, đánh giá và xác nhận hoàn tất từ cửa hàng CoVie.
          </p>
        </div>
        <Link
          href="/categories"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          <span>Tiếp tục mua sắm</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {isAuthLoading || loading ? (
        <div className="mt-8 rounded-2xl bg-[#F8FAFC] p-10 text-center text-[14px] text-[#475569]">
          Đang tải danh sách đơn hàng...
        </div>
      ) : !user ? (
        <div className="mt-8 rounded-[22px] bg-[#F8FAFC] px-6 py-16 text-center">
          <ClipboardList className="mx-auto mb-4 h-12 w-12 text-[#94A3B8]" aria-hidden="true" />
          <h2 className="text-[20px] font-bold text-[#0F172A]">Đăng nhập để xem đơn hàng</h2>
          <Link
            href="/login?next=/orders"
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
          >
            <span>Đăng nhập ngay</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          {/* Status Filter Tabs */}
          <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === t.key}
                onClick={() => setStatusFilter(t.key)}
                className={`h-9 rounded-full px-4 text-[13px] font-semibold transition-colors ${
                  statusFilter === t.key
                    ? 'bg-[#047857] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="mt-6 rounded-[22px] border border-[#E2E8F0] bg-[#F8FAFC] px-6 py-14 text-center">
              <Package className="mx-auto mb-3 h-10 w-10 text-[#94A3B8]" aria-hidden="true" />
              <h2 className="text-[18px] font-bold text-[#0F172A]">
                Chưa có đơn hàng trong mục này
              </h2>
              <Link
                href="/categories"
                className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
              >
                <span>Khám phá sản phẩm quanh bạn</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="mt-6 space-y-3.5">
              {filteredOrders.map((o) => (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  data-testid={`order-row-${o.id}`}
                  className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 transition-colors hover:border-[#6EE7B7] hover:bg-[#F8FAFC]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[15px] font-bold text-[#0F172A] group-hover:text-[#047857]">
                        Đơn #{o.orderCode || o.id.slice(0, 8)}
                      </span>
                      <span
                        data-status={o.status}
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getOrderStatusBadgeClass(o.status)}`}
                      >
                        {formatOrderStatusVi(o.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#475569]">
                      {o.merchant?.name || o.merchantName || 'Cửa hàng CoVie'}
                      {o.createdAt
                        ? ` · ${new Date(o.createdAt).toLocaleString('vi-VN')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="block text-[11px] text-[#64748B]">Tổng thanh toán</span>
                      <span className="whitespace-nowrap text-[16px] font-bold tabular-nums text-[#0F172A]">
                        {formatVnd(
                          o.pricing?.total ??
                            o.pricing?.knownTotal ??
                            o.pricing?.subtotal ??
                            o.total?.amount ??
                            o.totalAmount
                        )}
                      </span>
                    </div>
                    <ChevronRight className="h-5 w-5 text-[#94A3B8] group-hover:text-[#047857]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
