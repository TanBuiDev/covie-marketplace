'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  Star,
  Store,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, extractMoneyAmount, formatVnd, type MoneyValue } from '@/lib/covie-api';
import { OrderComplaintSection } from '@/components/orders/OrderComplaintSection';
import {
  formatOrderStatusVi,
  getOrderStatusBadgeClass,
  getServiceScheduleStatusVi,
} from '@/lib/order-status';

interface OrderDetail {
  id: string;
  orderCode?: string;
  type?: string;
  status: string;
  version: number;
  buyer?: { id?: string; displayName?: string };
  merchant?: { id?: string; name?: string };
  items?: Array<{
    id?: string;
    catalogItemId?: string;
    itemName?: string;
    variantName?: string;
    quantity: number;
    unitPrice?: MoneyValue;
    lineTotal?: MoneyValue;
  }>;
  pricing?: {
    subtotal?: MoneyValue;
    shippingFee?: MoneyValue;
    shippingFeeType?: string | null;
    total?: MoneyValue;
    knownTotal?: MoneyValue;
  };
  fulfillment?: {
    method?: string;
    addressText?: string;
    locationName?: string;
  };
  paymentMethod?: string;
  allowedActions?: string[];
  timeline?: Array<{ id?: string; eventType?: string; note?: string; createdAt?: string }>;
  createdAt?: string;
}

const ACTION_MAP: Record<string, { label: string; endpoint: string; tone: 'primary' | 'danger' | 'neutral' }> = {
  CONFIRM: { label: 'Xác nhận đơn', endpoint: 'confirm', tone: 'primary' },
  REJECT: { label: 'Từ chối đơn', endpoint: 'reject', tone: 'danger' },
  CANCEL: { label: 'Hủy đơn hàng', endpoint: 'cancel', tone: 'danger' },
  REQUEST_CANCELLATION: { label: 'Yêu cầu hủy đơn', endpoint: 'request-cancellation', tone: 'danger' },
  MARK_OUT_FOR_DELIVERY: { label: 'Bắt đầu giao hàng', endpoint: 'mark-out-for-delivery', tone: 'primary' },
  MARK_DELIVERED: { label: 'Đánh dấu đã giao', endpoint: 'mark-delivered', tone: 'primary' },
  MARK_READY_FOR_PICKUP: { label: 'Sẵn sàng để khách lấy', endpoint: 'mark-ready-for-pickup', tone: 'primary' },
  MARK_SERVICE_PERFORMED: { label: 'Đã thực hiện dịch vụ', endpoint: 'mark-service-performed', tone: 'primary' },
  CONFIRM_RECEIVED: { label: 'Xác nhận đã nhận hàng', endpoint: 'confirm-received', tone: 'primary' },
  CONFIRM_COMPLETED: { label: 'Xác nhận hoàn tất dịch vụ', endpoint: 'confirm-completed', tone: 'primary' },
};

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  // Review state
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setError(null);
    const res = await clientApi<OrderDetail>(`/orders/${encodeURIComponent(orderId)}`);
    if (!res.ok || !res.data) {
      setError(res.error || 'Không thể tải chi tiết đơn hàng.');
      setLoading(false);
      return;
    }
    setOrder(res.data);
    setLoading(false);
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    clientApi<OrderDetail>(`/orders/${encodeURIComponent(orderId)}`).then((res) => {
      if (!active) return;
      if (!res.ok || !res.data) {
        setError(res.error || 'Không thể tải chi tiết đơn hàng.');
      } else {
        setOrder(res.data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  const handleAction = async (actionKey: string) => {
    if (!order || actionBusy) return;
    const cfg = ACTION_MAP[actionKey];
    if (!cfg) return;
    setActionBusy(actionKey);
    const res = await clientApi<OrderDetail>(`/orders/${order.id}/${cfg.endpoint}`, {
      method: 'POST',
      headers: { 'If-Match': `"v${order.version}"` },
      body:
        actionKey.includes('CANCEL') || actionKey === 'REJECT'
          ? { reasonCode: 'BUYER_REQUEST', note: 'Cập nhật từ người dùng' }
          : {},
    });
    setActionBusy(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể thực hiện thao tác lúc này.');
      await loadOrder();
      return;
    }
    toast.success(`Đã cập nhật: ${cfg.label}`);
    await loadOrder();
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || submittingReview) return;
    setSubmittingReview(true);
    const res = await clientApi('/me/reviews', {
      method: 'POST',
      body: {
        orderId: order.id,
        rating,
        comment: comment.trim() || 'Sản phẩm và dịch vụ đúng như mô tả.',
      },
    });
    setSubmittingReview(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể gửi đánh giá cho đơn hàng này.');
      return;
    }
    setReviewSubmitted(true);
    toast.success('Cảm ơn bạn đã gửi đánh giá!');
  };

  if (loading) {
    return (
      <main id="main-content" className="mercur-container py-12 text-center text-[14px] text-[#555C54]">
        Đang tải chi tiết đơn hàng...
      </main>
    );
  }

  if (error || !order) {
    return (
      <main id="main-content" className="mercur-container py-12 text-center">
        <XCircle className="mx-auto h-10 w-10 text-[#942F28]" aria-hidden="true" />
        <h1 className="mt-3 text-[20px] font-bold text-[#252824]">Không thể hiển thị đơn hàng</h1>
        <p className="mt-1 text-[14px] text-[#555C54]">{error}</p>
        <Link
          href="/orders"
          className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại danh sách đơn</span>
        </Link>
      </main>
    );
  }

  const actionableButtons = (order.allowedActions || []).filter((a) => Boolean(ACTION_MAP[a]));
  const totalAmt = extractMoneyAmount(order.pricing?.total);
  const shippingAmt = extractMoneyAmount(order.pricing?.shippingFee);
  const totalAmount =
    totalAmt ??
    extractMoneyAmount(order.pricing?.knownTotal) ??
    extractMoneyAmount(order.pricing?.subtotal) ??
    null;

  return (
    <main id="main-content" className="mercur-container py-8">
      <Link
        href="/orders"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#555C54] hover:text-[#047857]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Quay lại danh sách đơn</span>
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[26px] font-bold tracking-[-0.025em] text-[#252824]">
              Đơn #{order.orderCode || order.id.slice(0, 8)}
            </h1>
            <span
              data-testid="order-detail-status"
              data-status={order.status}
              className={`rounded-full px-3 py-1 text-[12px] font-bold ${getOrderStatusBadgeClass(order.status)}`}
            >
              {order.type === 'SERVICE'
                ? getServiceScheduleStatusVi(order.status)
                : formatOrderStatusVi(order.status)}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#555C54]">
            {order.createdAt ? `Đặt lúc ${new Date(order.createdAt).toLocaleString('vi-VN')}` : ''}
            {order.paymentMethod ? ` · Thanh toán: ${order.paymentMethod}` : ''}
          </p>
        </div>

        {/* Live Role-Authorized Actions from Server allowedActions */}
        {actionableButtons.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {actionableButtons.map((act) => {
              const cfg = ACTION_MAP[act];
              return (
                <button
                  key={act}
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => void handleAction(act)}
                  data-testid={`order-action-${act}`}
                  className={`inline-flex h-10 items-center rounded-full px-5 text-[13px] font-semibold transition-colors disabled:opacity-50 ${
                    cfg.tone === 'primary'
                      ? 'bg-[#047857] text-white hover:bg-[#065F46]'
                      : 'border border-[#ECC6BD] bg-[#FCEBE7] text-[#942F28] hover:bg-[#F5D6CE]'
                  }`}
                >
                  {actionBusy === act ? 'Đang xử lý...' : cfg.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Items */}
          <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#DEDAD1] pb-3">
              <div className="flex items-center gap-2 font-bold text-[#252824]">
                <Store className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                <span>{order.merchant?.name || 'Cửa hàng CoVie'}</span>
              </div>
              {order.merchant?.id && (
                <Link
                  href={`/sellers/${order.merchant.id}`}
                  className="text-[13px] font-semibold text-[#047857] hover:underline"
                >
                  Xem cửa hàng
                </Link>
              )}
            </div>

            <ul className="divide-y divide-[#DEDAD1]">
              {(order.items || []).map((it, idx) => (
                <li key={it.id || idx} className="flex items-center justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-[15px] font-semibold text-[#252824]">
                      {it.itemName || 'Sản phẩm'}
                    </p>
                    <p className="text-[13px] text-[#555C54]">
                      {it.variantName ? `${it.variantName} · ` : ''}Số lượng: {it.quantity}
                    </p>
                  </div>
                  <span className="text-[15px] font-bold tabular-nums text-[#252824]">
                    {formatVnd(
                      extractMoneyAmount(it.lineTotal) ??
                        (extractMoneyAmount(it.unitPrice) ?? 0) * it.quantity
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Timeline */}
          {order.timeline && order.timeline.length > 0 && (
            <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
              <h2 className="mb-4 flex items-center gap-2 text-[16px] font-bold text-[#252824]">
                <Clock className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                <span>Lịch sử trạng thái</span>
              </h2>
              <ol className="space-y-3 border-l-2 border-[#86C9A5] pl-4">
                {order.timeline.map((ev, i) => (
                  <li key={ev.id || i} className="text-[13px]">
                    <p className="font-semibold text-[#252824]">{ev.eventType}</p>
                    {ev.note && <p className="text-[#555C54]">{ev.note}</p>}
                    {ev.createdAt && (
                      <p className="text-[12px] text-[#555C54]">
                        {new Date(ev.createdAt).toLocaleString('vi-VN')}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Order Complaint / CSKH Section (POL-03) */}
          <OrderComplaintSection orderId={order.id} />

          {/* Review form when COMPLETED */}
          {order.status === 'COMPLETED' && !reviewSubmitted && (
            <section id="review" className="scroll-mt-28 rounded-[22px] border border-[#DEDAD1] bg-white p-6">
              <h2 className="text-[16px] font-bold text-[#252824]">Đánh giá đơn hàng</h2>
              <form onSubmit={handleSubmitReview} className="mt-3 space-y-3">
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`Chấm ${n} sao`}
                      className="p-1"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          n <= rating
                            ? 'fill-[#F59E0B] text-[#F59E0B]'
                            : 'text-[#CBD5E1]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Chia sẻ trải nghiệm thực tế về chất lượng hàng hóa/dịch vụ..."
                  className="w-full rounded-xl border border-[#797F75] p-3 text-[14px] text-[#252824] focus:border-[#047857] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{submittingReview ? 'Đang gửi...' : 'Gửi đánh giá'}</span>
                </button>
              </form>
            </section>
          )}
        </div>

        {/* Summary Sidebar */}
        <aside className="space-y-5 lg:col-span-4">
          <div className="rounded-[22px] border border-[#DEDAD1] bg-[#FAF8F4] p-6 text-[14px]">
            <h2 className="text-[16px] font-bold text-[#252824]">Tổng kết thanh toán</h2>
            <div className="mt-4 space-y-2.5">
              <div className="flex justify-between text-[#555C54]">
                <span>Tạm tính</span>
                <span className="font-semibold tabular-nums text-[#252824]">
                  {formatVnd(order.pricing?.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#555C54]">
                <span>Phí giao nhận</span>
                <span className="font-semibold tabular-nums text-[#252824]">
                  {shippingAmt != null
                    ? formatVnd(shippingAmt)
                    : 'Phí giao hàng đang thỏa thuận'}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#DEDAD1] pt-3 text-[17px] font-bold text-[#252824]">
                <span>{totalAmt != null ? 'Tổng cộng' : 'Tiền hàng tạm tính'}</span>
                <span className="tabular-nums text-[#047857]">{formatVnd(totalAmount)}</span>
              </div>
              {totalAmt == null && (
                <p className="text-[12px] text-[#704800]">
                  Phí giao hàng đang thỏa thuận trực tiếp với cửa hàng (chưa cộng vào tổng cuối).
                </p>
              )}
              <p className="border-t border-[#DEDAD1] pt-2.5 text-[12px] text-[#555C54]">
                Thanh toán trực tiếp cho cửa hàng (COD hoặc chuyển khoản thỏa thuận). Trạng thái hoàn tất đơn
                và xác nhận đã thanh toán được theo dõi độc lập theo chính sách POL-02.
              </p>
            </div>
          </div>

          {order.fulfillment && (
            <div className="rounded-[22px] border border-[#DEDAD1] bg-white p-6 text-[13px]">
              <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-[#252824]">
                <MapPin className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                <span>Thông tin giao nhận</span>
              </h2>
              <p className="mt-2 font-medium text-[#252824]">
                Hình thức: {order.fulfillment.method || 'Tiêu chuẩn'}
              </p>
              {order.fulfillment.addressText && (
                <p className="mt-1 text-[#555C54]">{order.fulfillment.addressText}</p>
              )}
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
