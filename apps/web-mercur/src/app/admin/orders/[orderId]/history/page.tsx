'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { IconArrowLeft, IconClock, IconExternalLink } from '@tabler/icons-react';

import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi } from '@/lib/order-status';
import { PageHeader } from '@/components/admin-core/page-header';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminStatusBadge,
  AdminTableSkeleton,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';

interface OrderEventRow {
  id: string;
  type?: string;
  eventType?: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  actorContext?: string;
  actorType?: string;
  actorUserId?: string;
  note?: string | null;
  createdAt?: string;
}

interface OrderDetailSummary {
  id: string;
  orderCode?: string;
  status?: string;
  type?: string;
  merchant?: { merchantId?: string; id?: string; name?: string };
  buyer?: { userId?: string; id?: string; displayName?: string };
  pricing?: { total?: number | null; knownTotal?: number | null; subtotal?: number | null; shippingFee?: number | null; shippingFeeType?: string | null };
  createdAt?: string;
}

interface DirectPaymentRecord {
  paymentMethod?: string;
  subtotalVnd?: number;
  shippingFeeType?: string | null;
  shippingFeeVnd?: number | null;
  totalAmountVnd?: number | null;
  directPaymentStatus: string;
  confirmedByName?: string | null;
  confirmedAt?: string | null;
  basis?: string | null;
}

/** Ported from OrbynAdmin src/app/(app)/orders/[id]/page.tsx (MIT) */
export default function AdminOrderHistoryPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params?.orderId;

  const [detail, setDetail] = useState<OrderDetailSummary | null>(null);
  const [events, setEvents] = useState<OrderEventRow[]>([]);
  const [directPay, setDirectPay] = useState<DirectPaymentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    Promise.all([
      clientApi<OrderDetailSummary>(`/admin/orders/${orderId}`),
      clientApi<OrderEventRow[]>(`/admin/orders/${orderId}/events`),
      clientApi<DirectPaymentRecord>(`/admin/orders/${orderId}/direct-payment`),
    ]).then(([dRes, eRes, pRes]) => {
      if (!active) return;
      if (dRes.ok && dRes.data) setDetail(dRes.data);
      if (pRes.ok && pRes.data) setDirectPay(pRes.data);
      if (eRes.ok && Array.isArray(eRes.data)) {
        setEvents(eRes.data);
      } else if (!dRes.ok) {
        setError(dRes.error || eRes.error || 'Không thể tải lịch sử đơn hàng.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  const displayOrderCode = detail?.orderCode || orderId?.slice(0, 8) || '';
  const displayMerchant =
    detail?.merchant?.name ||
    (detail?.merchant?.merchantId ? `${detail.merchant.merchantId.slice(0, 8)}…` : '—');
  const displayAmount =
    detail?.pricing?.total ?? detail?.pricing?.knownTotal ?? detail?.pricing?.subtotal ?? 0;

  return (
    <div className="space-y-6" data-testid="admin-order-history-page">
      <PageHeader
        title={`Lịch sử đơn hàng ${displayOrderCode}`}
        description="Chuỗi sự kiện trạng thái và kiểm toán giao dịch theo thời gian thực."
      >
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/orders">
            <IconArrowLeft className="size-4" /> Danh sách đơn hàng
          </Link>
        </Button>
        {orderId && (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/orders/${orderId}`}>
              <IconExternalLink className="size-4" /> Xem phía người mua
            </Link>
          </Button>
        )}
      </PageHeader>

      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminTableSkeleton rows={4} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Tóm tắt đơn hàng</CardTitle>
              <CardDescription>Thông tin hiện hành của giao dịch</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Mã đơn</span>
                <span
                  data-testid="order-history-code"
                  className="font-medium tabular-nums"
                >
                  {displayOrderCode}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Trạng thái</span>
                <AdminStatusBadge
                  status={detail?.status}
                  label={formatOrderStatusVi(detail?.status)}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Cửa hàng</span>
                <span className="font-medium">{displayMerchant}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Giá trị</span>
                <span className="font-semibold tabular-nums">{formatVnd(displayAmount)}</span>
              </div>
              {directPay && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Phí giao hàng (POL-06)</span>
                    <span className="text-xs font-medium text-foreground">
                      {directPay.shippingFeeType === 'NEGOTIATED'
                        ? 'Phí giao hàng đang thỏa thuận'
                        : directPay.shippingFeeVnd != null
                          ? formatVnd(directPay.shippingFeeVnd)
                          : 'Không áp dụng'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Thanh toán trực tiếp (POL-02)</span>
                    <span className="text-xs font-medium text-foreground">
                      {directPay.directPaymentStatus === 'CONFIRMED_DIRECT'
                        ? 'Đã xác nhận thanh toán trực tiếp'
                        : 'Chưa xác nhận riêng'}
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Tạo lúc</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatDateTimeVi(detail?.createdAt)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Dòng thời gian sự kiện ({events.length})</CardTitle>
              <CardDescription>Mọi chuyển đổi trạng thái được ghi nhận trên backend</CardDescription>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <AdminEmptyState
                  title="Chưa có sự kiện nào"
                  description="Chưa ghi nhận sự kiện chuyển đổi trạng thái cho đơn hàng này."
                />
              ) : (
                <ol
                  data-testid="order-history-events"
                  className="relative space-y-4 border-l border-border pl-5"
                >
                  {events.map((ev) => {
                    const eventName = ev.type || ev.eventType || 'Cập nhật trạng thái';
                    const actor = ev.actorContext || ev.actorType;
                    return (
                      <li
                        key={ev.id}
                        data-testid="order-history-event-item"
                        className="relative"
                      >
                        <span className="absolute -left-[25px] top-1 flex size-3 items-center justify-center rounded-full border-2 border-primary bg-background" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {eventName}
                            </span>
                            {ev.toStatus && (
                              <AdminStatusBadge
                                status={ev.toStatus}
                                label={formatOrderStatusVi(ev.toStatus)}
                              />
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                            <IconClock className="size-3.5" />
                            {formatDateTimeVi(ev.createdAt)}
                          </span>
                        </div>
                        {ev.note && (
                          <p className="mt-1 text-xs text-muted-foreground">{ev.note}</p>
                        )}
                        {actor && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Tác nhân: {actor}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
