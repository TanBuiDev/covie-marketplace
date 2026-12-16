'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, ClipboardList, Store } from 'lucide-react';
import { clientApi, formatVnd } from '@/lib/covie-api';
import {
  formatOrderStatusVi,
  getOrderStatusBadgeClass,
  getServiceScheduleStatusVi,
} from '@/lib/order-status';

interface OrderDetailSnapshot {
  id: string;
  orderCode?: string;
  status?: string;
  type?: string;
  merchant?: { name?: string };
  pricing?: { subtotal?: number; shippingFee?: number | null; total?: number | null; knownTotal?: number };
  items?: Array<{ id?: string; itemName?: string; variantName?: string; quantity?: number; lineTotal?: number }>;
}

export default function CheckoutSuccessPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params?.orderId;
  const [order, setOrder] = useState<OrderDetailSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    clientApi<OrderDetailSnapshot>(`/orders/${encodeURIComponent(orderId)}`).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setOrder(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  const totalAmount =
    order?.pricing?.total ?? order?.pricing?.knownTotal ?? order?.pricing?.subtotal ?? null;

  return (
    <main id="main-content" className="mercur-container py-12">
      <div className="mx-auto max-w-xl rounded-[24px] border border-[#A7F3D0] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-[26px] font-bold tracking-[-0.025em] text-[#0F172A]">
          {order?.type === 'SERVICE' ? 'Đã gửi yêu cầu hẹn lịch!' : 'Đặt hàng thành công!'}
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">
          {order?.type === 'SERVICE'
            ? `${getServiceScheduleStatusVi(order.status)}. Tải lại trang này sẽ chỉ xem lại trạng thái đơn, không tạo yêu cầu trùng.`
            : 'Đơn hàng của bạn đã được ghi nhận trên hệ thống CoVie. Tải lại trang này sẽ chỉ xem lại trạng thái đơn, không tạo đơn trùng.'}
        </p>

        {loading ? (
          <div className="mt-6 rounded-2xl bg-[#F8FAFC] p-5 text-[14px] text-[#475569]">
            Đang tải thông tin đơn hàng từ máy chủ...
          </div>
        ) : order ? (
          <div
            data-testid="checkout-success-summary"
            className="mt-6 space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-left text-[14px]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Mã đơn hàng</span>
              <span className="font-bold text-[#0F172A]">{order.orderCode || order.id.slice(0, 8)}</span>
            </div>
            {order.merchant?.name && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[#475569]">
                  <Store className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                  <span>Cửa hàng</span>
                </span>
                <span className="font-semibold text-[#0F172A]">{order.merchant.name}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-[#475569]">Trạng thái</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${getOrderStatusBadgeClass(order.status)}`}
              >
                {order.type === 'SERVICE'
                  ? getServiceScheduleStatusVi(order.status)
                  : formatOrderStatusVi(order.status)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-[16px] font-bold">
              <span className="text-[#0F172A]">Tổng thanh toán</span>
              <span className="whitespace-nowrap tabular-nums text-[#047857]">{formatVnd(totalAmount)}</span>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl bg-[#F8FAFC] p-5 text-[13px] text-[#475569]">
            Đơn hàng #{orderId} đã được tạo. Bạn có thể theo dõi chi tiết trong mục Đơn hàng của tôi.
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {orderId && (
            <Link
              href={`/orders/${orderId}`}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              <span>Xem chi tiết đơn</span>
            </Link>
          )}
          <Link
            href="/categories"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-6 text-[14px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <span>Tiếp tục mua sắm</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}
