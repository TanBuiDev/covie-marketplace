'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardList, Package, Store } from 'lucide-react';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

interface OrderSummary {
  id: string;
  orderCode?: string;
  orderNumber?: string;
  type?: string;
  status: string;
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

export default function OrdersPage() {
  const { user, isAuthLoading } = useStorefront();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loadedForUserKey, setLoadedForUserKey] = useState<string | null>(null);
  const currentUserKey = user ? user.id ?? user.email ?? 'signed-in' : null;

  useEffect(() => {
    if (!currentUserKey) return;
    let active = true;
    clientApi<{ items?: OrderSummary[]; orders?: OrderSummary[] }>('/me/orders?limit=20').then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setOrders(res.data.items || res.data.orders || []);
      }
      setLoadedForUserKey(currentUserKey);
    });
    return () => {
      active = false;
    };
  }, [currentUserKey]);

  const loading = Boolean(currentUserKey) && loadedForUserKey !== currentUserKey;

  return (
    <main id="main-content" className="mercur-container py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-[#111827]">
            Đơn hàng của tôi
          </h1>
          <p className="mt-1 text-[14px] text-[#6B7280]">
            Theo dõi trạng thái xử lý, giao nhận và hoàn tất từ các cửa hàng CoVie.
          </p>
        </div>
        <Link
          href="/categories"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#111827] px-5 text-[13px] font-semibold text-white hover:bg-[#1F2937]"
        >
          <span>Tiếp tục mua sắm</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {isAuthLoading || loading ? (
        <div className="mt-8 rounded-2xl bg-[#F8F9FB] p-12 text-center text-[14px] text-[#6B7280]">
          Đang tải danh sách đơn hàng...
        </div>
      ) : !user ? (
        <div className="mt-8 rounded-[22px] bg-[#F8F9FB] px-6 py-16 text-center">
          <ClipboardList className="mx-auto mb-3 h-12 w-12 text-[#9CA3AF]" />
          <h2 className="text-[20px] font-bold text-[#111827]">Đăng nhập để xem đơn hàng</h2>
          <Link
            href="/login?next=/orders"
            className="mt-5 inline-flex h-11 items-center rounded-full bg-[#111827] px-7 text-[14px] font-semibold text-white"
          >
            Đăng nhập ngay
          </Link>
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-[22px] bg-[#F8F9FB] px-6 py-16 text-center">
          <Package className="mx-auto mb-3 h-12 w-12 text-[#9CA3AF]" />
          <h2 className="text-[19px] font-bold text-[#111827]">Bạn chưa có đơn hàng nào</h2>
          <p className="mt-1.5 text-[14px] text-[#6B7280]">
            Hãy khám phá các sản phẩm và dịch vụ gần bạn để đặt đơn đầu tiên.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#E5E7EB] bg-white p-5 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[15px] font-bold text-[#111827]">
                    Đơn #{ord.orderCode || ord.orderNumber || ord.id.slice(0, 8).toUpperCase()}
                  </span>
                  <span className="rounded-full bg-[#EEF2FF] px-3 py-0.5 text-[12px] font-semibold text-[#4F46E5]">
                    {ord.status}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[13px] text-[#6B7280]">
                  <Store className="h-4 w-4" />
                  <span>{ord.merchantName || 'Cửa hàng CoVie'}</span>
                  {ord.createdAt && (
                    <span>· {new Date(ord.createdAt).toLocaleString('vi-VN')}</span>
                  )}
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-[12px] text-[#6B7280]">Tổng cộng</div>
                <div className="text-[18px] font-extrabold tabular-nums text-[#111827]">
                  {formatVnd(ord.pricing?.total ?? ord.pricing?.knownTotal ?? ord.total?.amount ?? ord.totalAmount)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
