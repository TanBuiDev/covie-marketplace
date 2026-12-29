'use client';
import {Saved} from '@/components/deals/offers'
import type {Saving} from '@/lib/deals'
import {AppointmentCard} from '@/components/appointments/booking'

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowPath,
  CheckCircleSolid,
  ExclamationCircle,
  Tools,
} from '@medusajs/icons';
import { Printer } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi, getOrderStatusMeta } from '@/lib/order-status';
import { useSeller } from '@/components/seller-core/seller-context';
import { ChatStart } from '@/components/chat/chat-links';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SectionRow,
  SingleColumnPage,
  TwoColumnPage,
  type MercurBadgeTone,
} from '@/components/seller-core/page-layouts';

interface MoneyLike {
  amount?: number | null;
  currency?: string;
}

interface OrderDetailPayload {
  id: string;
  orderCode?: string;
  type?: string;
  status: string;
  version: number;
  source?: string;
  paymentMethod?: string;
  buyer?: { id?: string; displayName?: string; phone?: string; note?: string };
  merchant?: { id?: string; name?: string; locationName?: string };
  items?: Array<{
    id: string;
    itemName?: string;
    variantName?: string;
    quantity: number;
    unitPrice?: MoneyLike | number | null;
    lineTotal?: MoneyLike | number | null;
    itemType?: string;
  }>;
  pricing?: {
    promotion?:Saving;
    totalAmount?:number|null;
    subtotal?: MoneyLike | number | null;
    shippingFee?: MoneyLike | number | null;
    shippingFeeType?: string | null;
    knownTotal?: MoneyLike | number | null;
    total?: MoneyLike | number | null;
  };
  fulfillment?: {
    fulfillmentMethod?: string;
    deliveryAddressText?: string;
    pickupLocationName?: string;
    scheduledStartAt?: string;
    scheduledEndAt?: string;
    buyerNote?: string;
  };
  cancellation?: {
    status?: string;
    reasonCode?: string;
    note?: string | null;
    note?: string;
  };
  timeline?: Array<{
    id: string;
    eventType: string;
    actorContext?: string;
    fromStatus?: string;
    toStatus?: string;
    reasonCode?: string;
    note?: string | null;
    createdAt: string;
  }>;
  allowedActions?: string[];
  createdAt?: string;
  confirmedAt?: string;
  completedAt?: string;
}

function amt(v: MoneyLike | number | null | undefined): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v && typeof v === 'object' && typeof v.amount === 'number' && Number.isFinite(v.amount)) {
    return v.amount;
  }
  return null;
}

function statusTone(status: string): MercurBadgeTone {
  return getOrderStatusMeta(status).mercurTone;
}

const ACTION_CONFIG: Record<
  string,
  {
    label: string;
    endpoint: string;
    tone: 'primary' | 'neutral' | 'danger';
    needsReason?: boolean;
  }
> = {
  CONFIRM: { label: 'Xác nhận đơn', endpoint: 'confirm', tone: 'primary' },
  REJECT: { label: 'Từ chối đơn', endpoint: 'reject', tone: 'danger', needsReason: true },
  MARK_READY_FOR_PICKUP: {
    label: 'Sẵn sàng để khách nhận',
    endpoint: 'mark-ready-for-pickup',
    tone: 'primary',
  },
  MARK_OUT_FOR_DELIVERY: {
    label: 'Bắt đầu tự giao hàng',
    endpoint: 'mark-out-for-delivery',
    tone: 'primary',
  },
  MARK_DELIVERED: { label: 'Đã giao tới khách', endpoint: 'mark-delivered', tone: 'primary' },
  MARK_SERVICE_PERFORMED: {
    label: 'Đã thực hiện dịch vụ',
    endpoint: 'mark-service-performed',
    tone: 'primary',
  },
  ACCEPT_CANCELLATION: {
    label: 'Chấp nhận yêu cầu hủy',
    endpoint: 'accept-cancellation',
    tone: 'neutral',
  },
  REJECT_CANCELLATION: {
    label: 'Từ chối yêu cầu hủy',
    endpoint: 'reject-cancellation',
    tone: 'danger',
  },
  REPORT_BUYER_NO_SHOW: {
    label: 'Báo khách không đến nhận',
    endpoint: 'report-buyer-no-show',
    tone: 'danger',
  },
  CANCEL: { label: 'Hủy đơn hàng', endpoint: 'cancel', tone: 'danger', needsReason: true },
};

const PAYMENT_LABEL: Record<string, string> = {
  COD: 'Thanh toán trực tiếp tiền mặt khi nhận (COD)',
  BANK_TRANSFER_NEGOTIATED: 'Chuyển khoản trực tiếp thỏa thuận với cửa hàng',
};

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/orders/[id]/order-detail-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004).
 * Renders Seller-scoped order detail (`TwoColumnPage`) strictly inside `/seller/orders/[orderId]`
 * and only executes transitions authorized by server `allowedActions` (S08–S16).
 */
export default function SellerOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  const { activeMerchant } = useSeller();

  const [order, setOrder] = useState<OrderDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutating, setMutating] = useState<string | null>(null);
  const [reasonAction, setReasonAction] = useState<string | null>(null);
  const [reasonCode, setReasonCode] = useState('OUT_OF_STOCK');
  const [reasonNote, setReasonNote] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const loadOrder = useCallback(() => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    clientApi<OrderDetailPayload>(`/orders/${encodeURIComponent(orderId)}`, {
      signal: controller.signal,
    }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok || !res.data) {
        setError(res.error || `Không tìm thấy hoặc không có quyền xem đơn hàng (HTTP ${res.status})`);
        setOrder(null);
      } else {
        setError(null);
        setOrder(res.data);
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [orderId, refreshTick]);

  const executeAction = async (actionKey: string, payload?: Record<string, unknown>) => {
    const cfg = ACTION_CONFIG[actionKey];
    if (!cfg || !order) return;
    setMutating(actionKey);
    const res = await clientApi(`/orders/${encodeURIComponent(order.id)}/${cfg.endpoint}`, {
      method: 'POST',
      body: payload,
    });
    setMutating(null);
    if (!res.ok) {
      toast.error(res.error || `Không thể thực hiện thao tác (${res.status})`);
      return;
    }
    toast.success(`Đã thực hiện: ${cfg.label}`);
    setReasonAction(null);
    setReasonNote('');
    loadOrder();
  };

  if (loading) {
    return (
      <SingleColumnPage>
        <MercurContainer className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
          Đang tải chi tiết đơn hàng...
        </MercurContainer>
      </SingleColumnPage>
    );
  }

  if (error || !order) {
    return (
      <SingleColumnPage>
        <MercurContainer className="p-8 text-center" data-testid="seller-order-detail-error">
          <ExclamationCircle className="mx-auto size-6 text-[var(--ms-fg-error)]" />
          <p className="mt-2 text-[14px] font-medium text-[var(--ms-fg-base)]">
            {error || 'Không tìm thấy đơn hàng.'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link
              href="/seller/orders"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowLeft className="size-3.5" /> Quay về danh sách đơn
            </Link>
            <button
              type="button"
              onClick={loadOrder}
              className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white"
            >
              Thử lại
            </button>
          </div>
        </MercurContainer>
      </SingleColumnPage>
    );
  }

  const merchantMismatch =
    order.merchant?.id && order.merchant.id !== activeMerchant.id;
  const subAmt = amt(order.pricing?.subtotal) ?? 0;
  const shipAmt = amt(order.pricing?.shippingFee);
  const totalAmt = amt(order.pricing?.totalAmount??order.pricing?.total);
  const knownAmt = amt(order.pricing?.knownTotal) ?? subAmt;
  const isNegotiatedShipping =
    order.pricing?.shippingFeeType === 'NEGOTIATED' && totalAmt == null;

  const merchantActions = (order.allowedActions || []).filter((a) => Boolean(ACTION_CONFIG[a]));

  return (
    <SingleColumnPage>
      <div data-testid="seller-order-detail-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title={`Đơn hàng #${order.orderCode || order.id.slice(0, 8)}`}
          subtitle={`Tạo lúc ${
            order.createdAt
              ? new Date(order.createdAt).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                })
              : '—'
          } · Phiên bản v${order.version}`}
          badge={
            <>
              <MercurBadge tone={statusTone(order.status)}>
                {formatOrderStatusVi(order.status)}
              </MercurBadge>
              <MercurBadge tone="neutral">
                {order.type === 'SERVICE' ? 'Đơn dịch vụ' : 'Đơn hàng hóa'}
              </MercurBadge>
            </>
          }
          actions={
            <>
              <Link
                href="/seller/orders"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
              >
                <ArrowLeft className="size-3.5" />
                <span>Danh sách đơn</span>
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
              >
                <Printer className="size-3.5" />
                <span>In phiếu</span>
              </button>
              <button
                type="button"
                onClick={loadOrder}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
              >
                <ArrowPath className="size-3.5" />
                <span>Làm mới</span>
              </button>
            </>
          }
        />

        {merchantMismatch && (
          <div className="rounded-lg border border-[var(--ms-tag-orange-border)] bg-[var(--ms-tag-orange-bg)] px-4 py-2.5 text-[12px] text-[var(--ms-tag-orange-text)]">
            Lưu ý: Đơn hàng này thuộc cửa hàng <strong>{order.merchant?.name}</strong>, khác với
            cửa hàng đang chọn trên thanh bên ({activeMerchant.name}).
          </div>
        )}

        {/* Server-driven Allowed Actions Bar (S10–S15) */}
        <MercurContainer data-testid="seller-order-actions-card">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                Thao tác xử lý đơn hàng
              </h2>
              <p className="text-[12px] text-[var(--ms-fg-subtle)]">
                Chỉ hiển thị các chuyển trạng thái hợp lệ theo máy trạng thái máy chủ CoVie.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {merchantActions.length === 0 ? (
                <MercurBadge tone="neutral">
                  <CheckCircleSolid className="size-3.5" /> Không còn thao tác xử lý chờ thực hiện
                </MercurBadge>
              ) : (
                merchantActions.map((actKey) => {
                  const cfg = ACTION_CONFIG[actKey];
                  const cls =
                    cfg.tone === 'primary'
                      ? 'bg-[var(--ms-brand)] text-white hover:bg-[var(--ms-brand-hover)]'
                      : cfg.tone === 'danger'
                        ? 'border border-[var(--ms-border-error)] bg-[var(--ms-tag-red-bg)] text-[var(--ms-tag-red-text)] hover:opacity-90'
                        : 'border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]';
                  return (
                    <button
                      key={actKey}
                      type="button"
                      disabled={mutating !== null}
                      data-testid={`seller-order-action-${actKey}`}
                      onClick={() => {
                        if (cfg.needsReason) {
                          setReasonAction(actKey);
                        } else {
                          void executeAction(actKey);
                        }
                      }}
                      className={`inline-flex h-8 items-center rounded-md px-3 text-[12px] font-medium transition-colors disabled:opacity-50 ${cls}`}
                    >
                      {mutating === actKey ? 'Đang xử lý...' : cfg.label}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {reasonAction && (
            <div className="border-t border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] px-6 py-4">
              <p className="text-[13px] font-semibold text-[var(--ms-fg-base)]">
                Nhập lý do: {ACTION_CONFIG[reasonAction]?.label}
              </p>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="h-9 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] px-2.5 text-[13px] text-[var(--ms-fg-base)]"
                >
                  <option value="OUT_OF_STOCK">Hết hàng / Hết khung giờ</option>
                  <option value="OUT_OF_DELIVERY_AREA">Ngoài phạm vi tự giao</option>
                  <option value="BUYER_REQUEST">Theo yêu cầu khách hàng</option>
                  <option value="OTHER">Lý do khác</option>
                </select>
                <input
                  type="text"
                  value={reasonNote}
                  onChange={(e) => setReasonNote(e.target.value)}
                  placeholder="Ghi chú chi tiết gửi tới khách hàng..."
                  className="h-9 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                />
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={mutating !== null}
                  data-testid="seller-order-reason-confirm"
                  onClick={() =>
                    void executeAction(reasonAction, { reasonCode, note: reasonNote || undefined })
                  }
                  className="inline-flex h-8 items-center rounded-md bg-[var(--ms-button-danger)] px-3.5 text-[12px] font-medium text-white hover:bg-[var(--ms-button-danger-hover)]"
                >
                  Xác nhận
                </button>
                <button
                  type="button"
                  onClick={() => setReasonAction(null)}
                  className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
                >
                  Hủy bỏ
                </button>
              </div>
            </div>
          )}
        </MercurContainer>

        <TwoColumnPage>
          <TwoColumnPage.Main>
 {order.type==='SERVICE'&&<><AppointmentCard seller key={order.id+order.status} orderId={order.id}/><Link className="text-sm font-semibold text-emerald-800 underline" href="/seller/calendar">Lịch dịch vụ và phân công</Link></>}
            {/* Order Line Items */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Danh sách mặt hàng ({order.items?.length || 0})
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                {(order.items || []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-4 px-6 py-3.5">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[var(--ms-fg-base)]">
                        {item.itemName || 'Mặt hàng'}
                      </p>
                      <p className="text-[12px] text-[var(--ms-fg-subtle)]">
                        {item.variantName ? `Biến thể: ${item.variantName} · ` : ''}
                        SL: {item.quantity} × {formatVnd(amt(item.unitPrice) ?? 0)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[var(--ms-fg-base)]">
                      {formatVnd(amt(item.lineTotal) ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            </MercurContainer>

            {/* Pricing & Direct Payment Separation (POL-01, POL-02, POL-06) */}
            <MercurContainer data-testid="seller-order-pricing-card">
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Tổng tiền &amp; Thanh toán trực tiếp
                </h2>
                <MercurBadge tone="green">0% hoa hồng · 0 ₫ phí sàn</MercurBadge>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                <Saved value={order.pricing?.promotion}/>
                <SectionRow title={order.pricing?.promotion?.itemDiscount?'Tiền hàng sau giảm':'Tiền hàng tạm tính'} value={formatVnd(subAmt)} />
                <SectionRow
                  title="Phí giao hàng (POL-06)"
                  value={
                    isNegotiatedShipping
                      ? 'Phí giao hàng đang thỏa thuận (chưa chốt)'
                      : shipAmt === 0
                        ? '0 ₫ (Miễn phí / Nhận tại chỗ)'
                        : formatVnd(shipAmt)
                  }
                />
                <SectionRow
                  title="Tổng cộng hiển thị"
                  value={
                    <span className="font-semibold tabular-nums text-[var(--ms-fg-base)]">
                      {formatVnd(totalAmt ?? knownAmt)}
                      {isNegotiatedShipping ? ' + Phí giao hàng đang thỏa thuận' : ''}
                    </span>
                  }
                />
                <SectionRow
                  title="Phương thức thanh toán (POL-02)"
                  value={
                    PAYMENT_LABEL[order.paymentMethod || ''] ||
                    order.paymentMethod ||
                    'Thanh toán trực tiếp với cửa hàng'
                  }
                />
                <SectionRow
                  title="Tách bạch trạng thái (POL-02)"
                  value="Hoàn tất đơn và đã nhận thanh toán trực tiếp là hai dữ kiện riêng biệt; CoVie không thu hộ hay giữ tiền payout."
                />
              </div>
            </MercurContainer>

            {/* Order Timeline (S09) */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Lịch sử trạng thái ({order.timeline?.length || 0})
                </h2>
              </div>
              <div className="px-6 py-4">
                {!order.timeline || order.timeline.length === 0 ? (
                  <p className="text-[13px] text-[var(--ms-fg-muted)]">Chưa có sự kiện lịch sử.</p>
                ) : (
                  <ol className="space-y-3 border-l border-[var(--ms-border-strong)] pl-4">
                    {order.timeline.map((ev) => (
                      <li key={ev.id} className="relative text-[13px]">
                        <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-[var(--ms-brand)]" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-[var(--ms-fg-base)]">
                            {ev.eventType}
                            {ev.toStatus ? ` → ${formatOrderStatusVi(ev.toStatus)}` : ''}
                          </span>
                          <span className="text-[11px] text-[var(--ms-fg-muted)]">
                            {new Date(ev.createdAt).toLocaleString('vi-VN', {
                              timeZone: 'Asia/Ho_Chi_Minh',
                            })}
                          </span>
                        </div>
                        {ev.eventType==="ORDER_CREATED"&&ev.note&&<p className="mt-1 whitespace-pre-wrap break-words text-[var(--ms-fg-base)]"><strong>Ghi chú của khách hàng: </strong>{ev.note}</p>}
                        {ev.actorContext && (
                          <p className="text-[11px] text-[var(--ms-fg-subtle)]">
                            Bên thực hiện: {ev.actorContext}
                            {ev.reasonCode ? ` · Mã lý do: ${ev.reasonCode}` : ''}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </MercurContainer>
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            {/* Buyer & Fulfillment Scope */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Khách hàng &amp; Giao nhận
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                <SectionRow title="Khách hàng" value={order.buyer?.displayName || 'Khách hàng CoVie'} />
                <ChatStart topic="ORDER" subjectId={order.id} merchant={activeMerchant.id} />
                <SectionRow title="Chi nhánh xử lý" value={order.merchant?.locationName || activeMerchant.name} />
                <SectionRow
                  title="Hình thức"
                  value={order.fulfillment?.fulfillmentMethod || 'Tự giao / Nhận tại cửa hàng'}
                />
                {order.fulfillment?.deliveryAddressText && (
                  <SectionRow title="Địa chỉ giao" value={order.fulfillment.deliveryAddressText} />
                )}
                {order.fulfillment?.pickupLocationName && (
                  <SectionRow title="Điểm nhận" value={order.fulfillment.pickupLocationName} />
                )}
                {order.fulfillment?.scheduledStartAt && (
                  <SectionRow
                    title="Khung giờ lịch hẹn"
                    value={new Date(order.fulfillment.scheduledStartAt).toLocaleString('vi-VN', {
                      timeZone: 'Asia/Ho_Chi_Minh',
                    })}
                  />
                )}
              </div>
            </MercurContainer>

            {/* Support / Complaint Shortcut (S16) */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Khiếu nại &amp; Đổi trả (POL-03)
                </h2>
              </div>
              <div className="px-6 py-4 text-[13px] text-[var(--ms-fg-subtle)]">
                <p>
                  Mọi khiếu nại gắn với đơn hàng này được theo dõi tập trung tại mục Khiếu nại đơn
                  hàng để trao đổi trực tiếp với khách hàng và bộ phận CSKH CoVie.
                </p>
                <Link
                  href="/seller/support"
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
                >
                  <Tools className="size-3.5" />
                  <span>Mở quản lý khiếu nại</span>
                </Link>
              </div>
            </MercurContainer>
          </TwoColumnPage.Sidebar>
        </TwoColumnPage>
      </div>
    </SingleColumnPage>
  );
}
