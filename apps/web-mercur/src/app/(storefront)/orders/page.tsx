'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronRight, Package, Search } from 'lucide-react';
import { clientApi, extractMoneyAmount, formatVnd, type MoneyValue } from '@/lib/covie-api';
import { formatOrderStatusVi, getOrderStatusBadgeClass } from '@/lib/order-status';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';

interface OrderSummary {
  id: string;
  orderCode?: string;
  type?: string;
  status: string;
  merchant?: { name?: string };
  merchantName?: string;
  pricing?: {
    subtotal?: MoneyValue;
    shippingFee?: MoneyValue;
    shippingFeeType?: string | null;
    total?: MoneyValue;
    totalAmount?: number | null;
    knownTotal?: MoneyValue;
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
  const { user } = useStorefront();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PRODUCT' | 'SERVICE'>('ALL');
  const [query, setQuery] = useState('');
  const [loadedForUserKey, setLoadedForUserKey] = useState<string | null>(null);
  const currentUserKey = user ? user.id ?? user.email ?? 'signed-in' : null;

  useEffect(() => {
    if (!currentUserKey) return;
    let active = true;
    const controller = new AbortController();
    clientApi<{ items?: OrderSummary[]; orders?: OrderSummary[] }>('/me/orders?limit=50', {
      signal: controller.signal,
    }).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setOrders(res.data.items || res.data.orders || []);
      }
      setLoadedForUserKey(currentUserKey);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [currentUserKey]);

  const loading = Boolean(currentUserKey) && loadedForUserKey !== currentUserKey;

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (typeFilter !== 'ALL' && (o.type || 'PRODUCT') !== typeFilter) return false;
      if (statusFilter === 'PENDING' && !o.status.includes('PENDING')) return false;
      if (
        statusFilter === 'COMPLETED' &&
        !o.status.includes('COMPLETED') &&
        !o.status.includes('RECEIVED')
      ) {
        return false;
      }
      if (
        statusFilter === 'CANCELLED' &&
        !o.status.includes('CANCEL') &&
        !o.status.includes('REJECT')
      ) {
        return false;
      }
      if (
        statusFilter === 'ACTIVE' &&
        (o.status.includes('PENDING') ||
          o.status.includes('COMPLETED') ||
          o.status.includes('CANCEL') ||
          o.status.includes('REJECT'))
      ) {
        return false;
      }
      if (q) {
        const hay = `${o.orderCode || o.id} ${o.merchant?.name || o.merchantName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, typeFilter, query]);

  return (
    <BuyerAccountShell
      title="Đơn hàng của tôi"
      subtitle="Theo dõi trạng thái xử lý, giao nhận, đánh giá, thanh toán trực tiếp và mở khiếu nại theo chính sách CoVie."
      actions={
        <Link
          href="/categories"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] hover:bg-[#FAF8F4]"
        >
          <span>Tiếp tục mua sắm</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-4" data-testid="buyer-orders-page">
        {/* Filter & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === t.key}
                onClick={() => setStatusFilter(t.key)}
                className={`h-9 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                  statusFilter === t.key
                    ? 'bg-[#047857] text-white'
                    : 'border border-[#DEDAD1] bg-white text-[#555C54] hover:bg-[#FAF8F4]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo loại đơn"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'PRODUCT' | 'SERVICE')}
              className="h-9 rounded-full border border-[#DEDAD1] bg-white px-3 text-[12px] font-semibold text-[#252824]"
            >
              <option value="ALL">Mọi loại đơn</option>
              <option value="PRODUCT">Hàng hóa / Thanh lý</option>
              <option value="SERVICE">Dịch vụ</option>
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#555C54]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm mã đơn, cửa hàng..."
                className="h-9 w-52 rounded-full border border-[#DEDAD1] bg-white pl-8 pr-3 text-[12px] text-[#252824] focus:border-[#047857] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl bg-[#FAF8F4] p-10 text-center text-[14px] text-[#555C54]">
            Đang tải danh sách đơn hàng...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-[22px] border border-[#DEDAD1] bg-[#FAF8F4] px-6 py-14 text-center">
            <Package className="mx-auto mb-3 h-10 w-10 text-[#555C54]" aria-hidden="true" />
            <h2 className="text-[18px] font-bold text-[#252824]">
              Chưa có đơn hàng phù hợp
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
          <div className="space-y-3">
            {filteredOrders.map((o) => {
              const totalAmt = extractMoneyAmount(o.pricing?.totalAmount ?? o.pricing?.total);
              const knownAmt =
                totalAmt ??
                extractMoneyAmount(o.pricing?.knownTotal) ??
                extractMoneyAmount(o.pricing?.subtotal) ??
                extractMoneyAmount(o.total) ??
                o.totalAmount ??
                null;
              const isNegotiated = o.pricing?.shippingFeeType === 'NEGOTIATED' && totalAmt == null;

              return (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  data-testid={`order-row-${o.id}`}
                  className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#DEDAD1] bg-white p-5 transition-colors hover:border-[#86C9A5] hover:bg-[#FAF8F4]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[15px] font-bold text-[#252824] group-hover:text-[#047857]">
                        Đơn #{o.orderCode || o.id.slice(0, 8)}
                      </span>
                      <span
                        data-status={o.status}
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getOrderStatusBadgeClass(o.status)}`}
                      >
                        {formatOrderStatusVi(o.status)}
                      </span>
                      {o.type === 'SERVICE' && (
                        <span className="rounded-full bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#555C54]">
                          Dịch vụ
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-[#555C54]">
                      {o.merchant?.name || o.merchantName || 'Cửa hàng CoVie'}
                      {o.createdAt ? ` · ${new Date(o.createdAt).toLocaleString('vi-VN')}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="block text-[11px] text-[#555C54]">{isNegotiated?"Tạm tính chưa gồm phí":"Giá trị đơn"}</span>
                      <span className="whitespace-nowrap text-[16px] font-bold tabular-nums text-[#252824]">
                        {formatVnd(knownAmt)}
                      </span>
                      {isNegotiated && (
                        <span className="block text-[11px] font-medium text-[#704800]">
                          + Phí giao hàng đang thỏa thuận
                        </span>
                      )}
                    </div>
                    <ChevronRight className="h-5 w-5 text-[#555C54] group-hover:text-[#047857]" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </BuyerAccountShell>
  );
}
