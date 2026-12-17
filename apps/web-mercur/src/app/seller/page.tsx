'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowPath,
  ArrowUpRightMini,
  Buildings,
  CheckCircleSolid,
  ExclamationCircle,
  MapPin,
  Plus,
  ShoppingCart,
  Sparkles,
  Tag,
} from '@medusajs/icons';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatVnd } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import { normalizeSellerList, sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
  TwoColumnPage,
} from '@/components/seller-core/page-layouts';

interface SellerOrderPricing {
  subtotal?: { amount?: number | null } | number | null;
  knownTotal?: { amount?: number | null } | number | null;
  total?: { amount?: number | null } | number | null;
  shippingFeeType?: string | null;
}

interface SellerOrderItem {
  id: string;
  orderCode?: string;
  status?: string;
  type?: string;
  orderType?: string;
  pricing?: SellerOrderPricing | null;
  subtotal?: number;
  knownTotal?: number;
  totalAmount?: number | null;
  shippingFeeType?: string;
  createdAt?: string;
}

function moneyAmt(v: { amount?: number | null } | number | null | undefined): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v && typeof v === 'object' && typeof v.amount === 'number' && Number.isFinite(v.amount)) {
    return v.amount;
  }
  return null;
}

function resolveOrderAmount(o: SellerOrderItem): { amount: number; negotiated: boolean } {
  const total = moneyAmt(o.pricing?.total) ?? (typeof o.totalAmount === 'number' ? o.totalAmount : null);
  const known = moneyAmt(o.pricing?.knownTotal) ?? (typeof o.knownTotal === 'number' ? o.knownTotal : null);
  const sub = moneyAmt(o.pricing?.subtotal) ?? (typeof o.subtotal === 'number' ? o.subtotal : null);
  const feeType = o.pricing?.shippingFeeType || o.shippingFeeType || '';
  return {
    amount: total ?? known ?? sub ?? 0,
    negotiated: feeType === 'NEGOTIATED' && total == null,
  };
}

interface MetricCell {
  value: number | null;
  isExactTotal: boolean;
  sampleCap?: number;
  error: string | null;
}

type DateRangeDays = 7 | 30 | 90;

const ORDER_STATUS_LABEL: Record<string, { label: string; tone: 'neutral' | 'green' | 'blue' | 'orange' | 'red' }> = {
  PENDING_CONFIRMATION: { label: 'Chờ xác nhận', tone: 'orange' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'blue' },
  IN_PROGRESS: { label: 'Đang thực hiện', tone: 'blue' },
  READY_FOR_PICKUP: { label: 'Chờ khách lấy', tone: 'blue' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', tone: 'blue' },
  DELIVERED: { label: 'Đã giao', tone: 'green' },
  COMPLETED: { label: 'Hoàn tất', tone: 'green' },
  CANCELLED_BY_BUYER: { label: 'Khách hủy', tone: 'red' },
  CANCELLED_BY_MERCHANT: { label: 'Shop hủy', tone: 'red' },
  CANCELLED_BEFORE_CONFIRMATION: { label: 'Hủy trước xác nhận', tone: 'red' },
  REJECTED: { label: 'Từ chối', tone: 'red' },
};

function statusMeta(status?: string) {
  if (!status) return { label: 'Không rõ', tone: 'neutral' as const };
  return ORDER_STATUS_LABEL[status] || { label: status, tone: 'neutral' as const };
}

export default function SellerOverviewPage() {
  const { activeMerchant, scopeVersion, can } = useSeller();
  const [rangeDays, setRangeDays] = useState<DateRangeDays>(30);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [fetchedAtMs, setFetchedAtMs] = useState<number>(0);
  const [orders, setOrders] = useState<SellerOrderItem[]>([]);
  const [metrics, setMetrics] = useState<{
    orders: MetricCell;
    catalog: MetricCell;
    needs: MetricCell;
    locations: MetricCell;
  }>({
    orders: { value: null, isExactTotal: false, error: null },
    catalog: { value: null, isExactTotal: false, error: null },
    needs: { value: null, isExactTotal: false, error: null },
    locations: { value: null, isExactTotal: false, error: null },
  });

  // Track latest request ID to discard stale responses if merchant switches mid-flight
  const requestSeqRef = useRef(0);

  const [refreshTick, setRefreshTick] = useState(0);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++requestSeqRef.current;
    const ORDERS_LIMIT = 50;
    const NEEDS_LIMIT = 50;

    Promise.all([
      sellerApi<unknown>(activeMerchant.id, `/orders?limit=${ORDERS_LIMIT}`, {
        signal: controller.signal,
      }),
      sellerApi<unknown>(activeMerchant.id, '/catalog-items', {
        signal: controller.signal,
      }),
      sellerApi<unknown>(activeMerchant.id, `/need-requests?limit=${NEEDS_LIMIT}`, {
        signal: controller.signal,
      }),
      sellerApi<unknown>(activeMerchant.id, '/locations', {
        signal: controller.signal,
      }),
    ])
      .then(([oRes, cRes, nRes, lRes]) => {
        if (seq !== requestSeqRef.current) return;

        const ordEnv = oRes.ok
          ? normalizeSellerList<SellerOrderItem>(oRes.data, ORDERS_LIMIT)
          : null;
        const catEnv = cRes.ok ? normalizeSellerList<unknown>(cRes.data) : null;
        const needEnv = nRes.ok ? normalizeSellerList<unknown>(nRes.data, NEEDS_LIMIT) : null;
        const locEnv = lRes.ok ? normalizeSellerList<unknown>(lRes.data) : null;

        setOrders(ordEnv?.items || []);
        setMetrics({
          orders: ordEnv
            ? {
                value: ordEnv.total ?? ordEnv.items.length,
                isExactTotal: ordEnv.isExactTotal,
                sampleCap: ORDERS_LIMIT,
                error: null,
              }
            : { value: null, isExactTotal: false, error: oRes.error || `HTTP ${oRes.status}` },
          catalog: catEnv
            ? {
                value: catEnv.total ?? catEnv.items.length,
                isExactTotal: catEnv.isExactTotal,
                error: null,
              }
            : { value: null, isExactTotal: false, error: cRes.error || `HTTP ${cRes.status}` },
          needs: needEnv
            ? {
                value: needEnv.total ?? needEnv.items.length,
                isExactTotal: needEnv.isExactTotal,
                sampleCap: NEEDS_LIMIT,
                error: null,
              }
            : { value: null, isExactTotal: false, error: nRes.error || `HTTP ${nRes.status}` },
          locations: locEnv
            ? {
                value: locEnv.total ?? locEnv.items.length,
                isExactTotal: locEnv.isExactTotal,
                error: null,
              }
            : { value: null, isExactTotal: false, error: lRes.error || `HTTP ${lRes.status}` },
        });
        const now = new Date();
        setFetchedAtMs(now.getTime());
        setLastUpdated(now.toLocaleTimeString('vi-VN'));
        setLoading(false);
      })
      .catch(() => {
        if (seq !== requestSeqRef.current) return;
        setLoading(false);
      });

    return () => {
      requestSeqRef.current += 1;
      controller.abort();
    };
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  // Compute daily series & status breakdown strictly within selected date window from fetched orders
  const { windowOrders, gmvInWindow, dailySeries, statusSeries } = useMemo(() => {
    const cutoff = fetchedAtMs > 0 ? fetchedAtMs - rangeDays * 24 * 60 * 60 * 1000 : 0;
    const filtered = orders.filter((o) => {
      if (!o.createdAt || cutoff === 0) return true;
      const t = new Date(o.createdAt).getTime();
      return Number.isNaN(t) ? true : t >= cutoff;
    });

    const excluded = new Set([
      'CANCELLED_BY_BUYER',
      'CANCELLED_BY_MERCHANT',
      'CANCELLED_BEFORE_CONFIRMATION',
      'REJECTED',
      'EXPIRED',
    ]);

    let gmv = 0;
    const byDay = new Map<string, { date: string; gmvK: number; orders: number }>();
    const byStatus = new Map<string, number>();

    for (const o of filtered) {
      const st = statusMeta(o.status).label;
      byStatus.set(st, (byStatus.get(st) || 0) + 1);

      const { amount } = resolveOrderAmount(o);
      const validGmv = !excluded.has(o.status || '') ? amount : 0;
      gmv += validGmv;

      const dayKey = o.createdAt
        ? new Date(o.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
        : 'Khác';
      const cur = byDay.get(dayKey) || { date: dayKey, gmvK: 0, orders: 0 };
      cur.gmvK += Math.round(validGmv / 1000);
      cur.orders += 1;
      byDay.set(dayKey, cur);
    }

    return {
      windowOrders: filtered,
      gmvInWindow: gmv,
      dailySeries: Array.from(byDay.values()).reverse(),
      statusSeries: Array.from(byStatus.entries()).map(([status, count]) => ({ status, count })),
    };
  }, [orders, rangeDays, fetchedAtMs]);

  const kpiCards = [
    {
      id: 'orders',
      label: 'Đơn hàng cửa hàng',
      href: '/seller/orders',
      icon: <ShoppingCart className="size-4 text-[var(--ms-fg-subtle)]" />,
      cell: metrics.orders,
      detail: metrics.orders.error
        ? `Lỗi tải dữ liệu (${metrics.orders.error})`
        : metrics.orders.isExactTotal
          ? `Tổng chính xác · ${windowOrders.length} đơn trong ${rangeDays} ngày`
          : `Mẫu ${metrics.orders.sampleCap} đơn gần nhất (còn thêm trang)`,
    },
    {
      id: 'catalog',
      label: 'Sản phẩm & Dịch vụ',
      href: '/seller/catalog',
      icon: <Tag className="size-4 text-[var(--ms-fg-subtle)]" />,
      cell: metrics.catalog,
      detail: metrics.catalog.error
        ? `Lỗi tải dữ liệu (${metrics.catalog.error})`
        : metrics.catalog.isExactTotal
          ? 'Tổng mặt hàng đang quản lý'
          : 'Đếm trên trang đầu danh mục',
    },
    {
      id: 'needs',
      label: 'Nhu cầu quanh khu vực',
      href: '/seller/needs',
      icon: <Sparkles className="size-4 text-[var(--ms-fg-subtle)]" />,
      cell: metrics.needs,
      detail: metrics.needs.error
        ? `Lỗi tải dữ liệu (${metrics.needs.error})`
        : metrics.needs.isExactTotal
          ? 'Nhu cầu phù hợp địa bàn phục vụ'
          : `Mẫu tối đa ${metrics.needs.sampleCap} nhu cầu mới nhất`,
    },
    {
      id: 'locations',
      label: 'Chi nhánh & Điểm bán',
      href: '/seller/locations',
      icon: <MapPin className="size-4 text-[var(--ms-fg-subtle)]" />,
      cell: metrics.locations,
      detail: metrics.locations.error
        ? `Lỗi tải dữ liệu (${metrics.locations.error})`
        : 'Chi nhánh thuộc cửa hàng hiện tại',
    },
  ];

  return (
    <SingleColumnPage>
      <div data-testid="seller-overview-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title={`Tổng quan — ${activeMerchant.name}`}
          subtitle={`Dữ liệu trực tiếp theo phạm vi cửa hàng · Cập nhật lúc ${lastUpdated || 'đang tải…'}`}
          badge={
            <MercurBadge tone="neutral">
              Phạm vi: {rangeDays} ngày
            </MercurBadge>
          }
          actions={
            <>
              <div
                role="tablist"
                aria-label="Khoảng thời gian thống kê"
                className="inline-flex rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] p-0.5"
              >
                {([7, 30, 90] as DateRangeDays[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={rangeDays === d}
                    onClick={() => setRangeDays(d)}
                    className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      rangeDays === d
                        ? 'bg-[var(--ms-button-inverted)] text-[var(--ms-fg-on-inverted)]'
                        : 'text-[var(--ms-fg-subtle)] hover:text-[var(--ms-fg-base)]'
                    }`}
                  >
                    {d} ngày
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void loadDashboard()}
                disabled={loading}
                data-testid="seller-overview-refresh"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-50"
              >
                <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>

              {can('MANAGE_CATALOG_STRUCTURE') && (
                <Link
                  href="/seller/catalog"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
                >
                  <Plus className="size-3.5" />
                  <span>Quản lý sản phẩm</span>
                </Link>
              )}
            </>
          }
        />

        {/* KPI Cards Row (OrbynAdmin composition rendered strictly in Mercur Vendor cards) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => (
            <Link
              key={card.id}
              href={card.href}
              data-testid={`seller-kpi-${card.id}`}
              className="ms-card-interactive flex flex-col justify-between p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  {card.label}
                </span>
                {card.icon}
              </div>

              <div className="mt-2.5 flex items-baseline gap-2">
                {loading ? (
                  <span className="text-[22px] font-semibold tabular-nums text-[var(--ms-fg-muted)]">
                    —
                  </span>
                ) : card.cell.error ? (
                  <span
                    data-testid={`seller-kpi-${card.id}-error`}
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--ms-fg-error)]"
                  >
                    <ExclamationCircle className="size-4" /> Không tải được
                  </span>
                ) : (
                  <>
                    <span className="text-[24px] font-semibold tabular-nums text-[var(--ms-fg-base)]">
                      {card.cell.value}
                    </span>
                    {!card.cell.isExactTotal && (
                      <MercurBadge tone="orange">Mẫu</MercurBadge>
                    )}
                  </>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--ms-fg-muted)]">
                <span className="truncate">{card.detail}</span>
                <ArrowUpRightMini className="size-3.5 shrink-0 text-[var(--ms-fg-subtle)]" />
              </div>
            </Link>
          ))}
        </div>

        {/* Two-Column Mercur Dashboard Workspace */}
        <TwoColumnPage>
          <TwoColumnPage.Main>
            {/* GMV & Orders Chart (from real merchant orders within date range) */}
            <MercurContainer>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Giá trị đơn hợp lệ trong {rangeDays} ngày ({formatVnd(gmvInWindow)})
                  </h2>
                  <p className="text-[12px] text-[var(--ms-fg-subtle)]">
                    {metrics.orders.isExactTotal
                      ? 'Tính trên toàn bộ đơn hàng trả về của cửa hàng (loại trừ đơn hủy/từ chối; đơn vị: nghìn ₫)'
                      : `Tổng hợp theo mẫu ${orders.length} đơn mới nhất trong kỳ (không giả lập tổng toàn thời gian)`}
                  </p>
                </div>
                <MercurBadge tone="green">Hoa hồng sàn 0% (POL-01)</MercurBadge>
              </div>
              <div className="h-[240px] w-full px-4 py-4">
                {metrics.orders.error ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-[13px] text-[var(--ms-fg-error)]">
                    <ExclamationCircle className="size-5" />
                    <span>Không thể tải biểu đồ đơn hàng ({metrics.orders.error}).</span>
                    <button
                      type="button"
                      onClick={() => void loadDashboard()}
                      className="rounded-md border border-[var(--ms-border-base)] px-3 py-1 text-[12px] text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
                    >
                      Thử lại
                    </button>
                  </div>
                ) : dailySeries.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-[13px] text-[var(--ms-fg-muted)]">
                    Chưa có đơn hàng nào trong {rangeDays} ngày gần đây.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="sellerGmvFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#047857" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#047857" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ms-border-base)" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--ms-fg-muted)' }} />
                      <YAxis tick={{ fontSize: 11, fill: 'var(--ms-fg-muted)' }} width={48} />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: 'var(--ms-bg-base)',
                          borderColor: 'var(--ms-border-base)',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="gmvK"
                        name="Giá trị (nghìn ₫)"
                        stroke="#047857"
                        strokeWidth={2}
                        fill="url(#sellerGmvFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </MercurContainer>

            {/* Recent Orders Table (stays strictly inside Seller scope -> /seller/orders) */}
            <MercurContainer>
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Đơn hàng gần đây
                  </h2>
                  <p className="text-[12px] text-[var(--ms-fg-subtle)]">
                    Hiển thị tối đa 8 đơn mới nhất thuộc cửa hàng {activeMerchant.name}
                  </p>
                </div>
                <Link
                  href="/seller/orders"
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ms-fg-interactive)] hover:underline"
                >
                  <span>Xem tất cả</span>
                  <ArrowUpRightMini className="size-3.5" />
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[11px] font-medium uppercase tracking-wide text-[var(--ms-fg-muted)]">
                      <th className="px-5 py-2.5">Mã đơn</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5 text-right">Giá trị</th>
                      <th className="px-5 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ms-border-base)]">
                    {loading ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-6 text-center text-[var(--ms-fg-muted)]">
                          Đang tải danh sách đơn hàng...
                        </td>
                      </tr>
                    ) : orders.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-[var(--ms-fg-muted)]">
                          Cửa hàng chưa có đơn hàng nào.
                        </td>
                      </tr>
                    ) : (
                      orders.slice(0, 8).map((o) => {
                        const st = statusMeta(o.status);
                        const { amount, negotiated: isNegotiated } = resolveOrderAmount(o);
                        return (
                          <tr
                            key={o.id}
                            className="transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                          >
                            <td className="px-5 py-3 font-mono text-[12px] font-medium text-[var(--ms-fg-base)]">
                              {o.orderCode || o.id.slice(0, 8)}
                            </td>
                            <td className="px-4 py-3">
                              <MercurBadge tone={st.tone}>{st.label}</MercurBadge>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-[var(--ms-fg-base)]">
                              {formatVnd(amount)}
                              {isNegotiated && (
                                <span className="block text-[11px] text-[var(--ms-fg-muted)]">
                                  + Phí giao hàng đang thỏa thuận
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <Link
                                href={`/seller/orders/${o.id}`}
                                className="text-[12px] font-medium text-[var(--ms-fg-interactive)] hover:underline"
                              >
                                Xử lý
                              </Link>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </MercurContainer>
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            {/* Status Breakdown Chart */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Phân bổ trạng thái ({rangeDays} ngày)
                </h2>
                <p className="text-[12px] text-[var(--ms-fg-subtle)]">
                  Theo các đơn đã tải của cửa hàng
                </p>
              </div>
              <div className="h-[200px] w-full px-4 py-3">
                {statusSeries.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-[12px] text-[var(--ms-fg-muted)]">
                    Chưa có dữ liệu trạng thái
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusSeries} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--ms-fg-muted)' }} />
                      <YAxis
                        type="category"
                        dataKey="status"
                        width={110}
                        tick={{ fontSize: 11, fill: 'var(--ms-fg-subtle)' }}
                      />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: 'var(--ms-bg-base)',
                          borderColor: 'var(--ms-border-base)',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" name="Số đơn" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </MercurContainer>

            {/* Store Setup Checklist (S05 — Mercur Shell Store Setup parity) */}
            <MercurContainer>
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Tiến độ thiết lập cửa hàng
                </h2>
                <MercurBadge tone="neutral">
                  {[
                    Boolean(activeMerchant.name),
                    (metrics.locations.value ?? 0) > 0,
                    (metrics.catalog.value ?? 0) > 0,
                  ].filter(Boolean).length}
                  /3 mục
                </MercurBadge>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]" data-testid="seller-setup-checklist">
                {[
                  {
                    id: 'profile',
                    label: 'Hồ sơ & liên hệ cửa hàng',
                    done: Boolean(activeMerchant.name),
                    href: '/seller/settings',
                  },
                  {
                    id: 'location',
                    label: 'Thiết lập chi nhánh & vùng giao',
                    done: (metrics.locations.value ?? 0) > 0,
                    href: '/seller/locations',
                  },
                  {
                    id: 'catalog',
                    label: 'Đăng mặt hàng / dịch vụ đầu tiên',
                    done: (metrics.catalog.value ?? 0) > 0,
                    href: '/seller/catalog/new',
                  },
                ].map((step) => (
                  <Link
                    key={step.id}
                    href={step.href}
                    className="flex items-center justify-between gap-2 px-5 py-3 text-[13px] transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <CheckCircleSolid
                        className="size-4 shrink-0"
                        style={{
                          color: step.done ? 'var(--ms-brand)' : 'var(--ms-fg-muted)',
                        }}
                      />
                      <span
                        className={step.done ? 'text-[var(--ms-fg-subtle)]' : 'font-medium text-[var(--ms-fg-base)]'}
                      >
                        {step.label}
                      </span>
                    </span>
                    <span className="text-[11px] font-medium text-[var(--ms-fg-muted)]">
                      {step.done ? 'Xong' : 'Cần làm'}
                    </span>
                  </Link>
                ))}
              </div>
            </MercurContainer>

            {/* Quick Actions */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Thao tác nhanh
                </h2>
              </div>
              <div className="flex flex-col divide-y divide-[var(--ms-border-base)]">
                {[
                  { label: 'Xử lý đơn hàng mới', href: '/seller/orders', icon: <ShoppingCart className="size-4" /> },
                  { label: 'Phản hồi nhu cầu quanh bạn', href: '/seller/needs', icon: <Sparkles className="size-4" /> },
                  { label: 'Cập nhật tồn kho chi nhánh', href: '/seller/inventory', icon: <Buildings className="size-4" /> },
                  { label: 'Xem khiếu nại đơn hàng (POL-03)', href: '/seller/support', icon: <ExclamationCircle className="size-4" /> },
                ].map((act) => (
                  <Link
                    key={act.href}
                    href={act.href}
                    className="flex items-center justify-between gap-2 px-5 py-3 text-[13px] font-medium text-[var(--ms-fg-base)] transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                  >
                    <span className="flex items-center gap-2.5 text-[var(--ms-fg-subtle)]">
                      {act.icon}
                      <span className="text-[var(--ms-fg-base)]">{act.label}</span>
                    </span>
                    <ArrowUpRightMini className="size-4 text-[var(--ms-fg-muted)]" />
                  </Link>
                ))}
              </div>
            </MercurContainer>
          </TwoColumnPage.Sidebar>
        </TwoColumnPage>
      </div>
    </SingleColumnPage>
  );
}
