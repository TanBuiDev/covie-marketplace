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
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatVnd } from '@/lib/covie-api';
import { getOrderStatusMeta, isTerminalOrderStatus } from '@/lib/order-status';
import { useSeller } from '@/components/seller-core/seller-context';
import { SellerWorkCenter } from '@/components/seller-core/work-center';
import { normalizeSellerList, sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurButton,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
  TwoColumnPage,
} from '@/components/seller-core/page-layouts';

interface DailyBucket {
  date: string;
  ordersCount: number;
  validOrdersCount: number;
  completedOrdersCount: number;
  negotiatedShippingOrdersCount: number;
  validOrderValueVnd: number;
}

interface StatusBreakdownRow {
  status: string;
  count: number;
  validOrderValueVnd: number;
  sharePct: number;
}

interface RecentOrderRow {
  id: string;
  orderCode: string;
  orderType: string;
  status: string;
  knownAmountVnd: number;
  totalAmountVnd: number | null;
  shippingFeeType: string | null;
  negotiatedShippingPending: boolean;
  createdAt: string;
}

interface MerchantAnalyticsOverview {
  metricVersion: string;
  timezone: string;
  rangeDays: number;
  filterStatus: string;
  dataCompleteness: string;
  locationRestricted: boolean;
  totalOrdersAllTime: number;
  ordersInPeriod: number;
  validOrdersInPeriod: number;
  completedOrdersInPeriod: number;
  excludedOrdersInPeriod: number;
  issueOrdersInPeriod: number;
  negotiatedShippingOrdersInPeriod: number;
  validOrderValueVnd: number;
  completedOrderValueVnd: number;
  platformCommissionVnd: number;
  platformProcessingFeeVnd: number;
  activeCatalogItemsCount: number;
  totalCatalogItemsCount: number;
  activeLocationsCount: number;
  lowStockCount: number;
  dailySeries: DailyBucket[];
  statusBreakdown: StatusBreakdownRow[];
  recentOrders: RecentOrderRow[];
}

type DateRangeDays = 7 | 30 | 90;

function formatShortIsoDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

function formatFullIsoDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `Ngày ${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function SellerOverviewPage() {
  const { activeMerchant, scopeVersion, can } = useSeller();
  const [rangeDays, setRangeDays] = useState<DateRangeDays>(30);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [overview, setOverview] = useState<MerchantAnalyticsOverview | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [needsCount, setNeedsCount] = useState<{ value: number | null; isExact: boolean; error: string | null }>({
    value: null,
    isExact: false,
    error: null,
  });

  const requestSeqRef = useRef(0);
  const [refreshTick, setRefreshTick] = useState(0);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++requestSeqRef.current;

    Promise.all([
      sellerApi<MerchantAnalyticsOverview>(
        activeMerchant.id,
        `/analytics/overview?days=${rangeDays}`,
        { signal: controller.signal }
      ),
      sellerApi<unknown>(activeMerchant.id, '/need-requests?limit=50', {
        signal: controller.signal,
      }),
    ])
      .then(([ovRes, nRes]) => {
        if (seq !== requestSeqRef.current) return;
        if (ovRes.ok && ovRes.data) {
          setOverview(ovRes.data);
          setOverviewError(null);
        } else {
          setOverview(null);
          setOverviewError(ovRes.error || `HTTP ${ovRes.status}`);
        }

        if (nRes.ok) {
          const nEnv = normalizeSellerList<unknown>(nRes.data, 50);
          setNeedsCount({
            value: nEnv.total ?? nEnv.items.length,
            isExact: nEnv.isExactTotal,
            error: null,
          });
        } else {
          setNeedsCount({
            value: null,
            isExact: false,
            error: nRes.error || `HTTP ${nRes.status}`,
          });
        }

        setLastUpdated(new Date().toLocaleTimeString('vi-VN'));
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
  }, [activeMerchant.id, scopeVersion, rangeDays, refreshTick]);

  const dailyChartData = useMemo(() => {
    if (!overview?.dailySeries) return [];
    return overview.dailySeries.map((b) => ({
      date: b.date,
      label: formatShortIsoDate(b.date),
      validOrderValueVnd: b.validOrderValueVnd,
      ordersCount: b.ordersCount,
      validOrdersCount: b.validOrdersCount,
    }));
  }, [overview]);

  const statusRows = useMemo(() => {
    if (!overview?.statusBreakdown) return [];
    const maxCount = Math.max(1, ...overview.statusBreakdown.map((s) => s.count));
    return overview.statusBreakdown.map((s) => {
      const meta = getOrderStatusMeta(s.status);
      return {
        status: s.status,
        label: meta.label,
        tone: meta.mercurTone,
        color: meta.chartColor,
        count: s.count,
        sharePct: s.sharePct,
        widthPct: Math.max(4, Math.round((s.count / maxCount) * 100)),
      };
    });
  }, [overview]);

  const kpiCards = [
    {
      id: 'orders',
      label: 'Đơn hàng cửa hàng',
      href: '/seller/orders',
      icon: <ShoppingCart className="size-4 text-[var(--ms-fg-subtle)]" />,
      value: overview ? overview.totalOrdersAllTime : null,
      error: overviewError,
      detail: overviewError
        ? `Lỗi tải dữ liệu (${overviewError})`
        : overview
          ? `${overview.ordersInPeriod} đơn trong ${rangeDays} ngày (${overview.validOrdersInPeriod} hợp lệ)`
          : 'Đang tải…',
    },
    {
      id: 'catalog',
      label: 'Sản phẩm & Dịch vụ',
      href: '/seller/catalog',
      icon: <Tag className="size-4 text-[var(--ms-fg-subtle)]" />,
      value: overview ? overview.totalCatalogItemsCount : null,
      error: overviewError,
      detail: overviewError
        ? `Lỗi tải dữ liệu (${overviewError})`
        : overview
          ? `${overview.activeCatalogItemsCount} mặt hàng đang mở bán`
          : 'Đang tải…',
    },
    {
      id: 'needs',
      label: 'Nhu cầu quanh khu vực',
      href: '/seller/needs',
      icon: <Sparkles className="size-4 text-[var(--ms-fg-subtle)]" />,
      value: needsCount.value,
      error: needsCount.error,
      detail: needsCount.error
        ? `Lỗi tải dữ liệu (${needsCount.error})`
        : needsCount.isExact
          ? 'Nhu cầu phù hợp địa bàn phục vụ'
          : 'Hiển thị tối đa 50 nhu cầu mới nhất',
    },
    {
      id: 'locations',
      label: 'Chi nhánh & Điểm bán',
      href: '/seller/locations',
      icon: <MapPin className="size-4 text-[var(--ms-fg-subtle)]" />,
      value: overview ? overview.activeLocationsCount : null,
      error: overviewError,
      detail: overviewError
        ? `Lỗi tải dữ liệu (${overviewError})`
        : overview?.locationRestricted
          ? 'Giới hạn theo chi nhánh được phân công'
          : 'Chi nhánh đang hoạt động của cửa hàng',
    },
  ];

  const setupSteps = [
    {
      id: 'profile',
      label: 'Hồ sơ & liên hệ cửa hàng',
      done: Boolean(activeMerchant.name),
      href: '/seller/settings',
    },
    {
      id: 'location',
      label: 'Thiết lập chi nhánh & vùng giao',
      done: (overview?.activeLocationsCount ?? 0) > 0,
      href: '/seller/locations',
    },
    {
      id: 'catalog',
      label: 'Đăng mặt hàng / dịch vụ đầu tiên',
      done: (overview?.totalCatalogItemsCount ?? 0) > 0,
      href: '/seller/catalog/new',
    },
  ];
  const completedSetupCount = setupSteps.filter((s) => s.done).length;

  return (
    <SingleColumnPage>
      <div data-testid="seller-overview-page" className="flex flex-col gap-y-4">
        <MercurPageHeader
          title={`Tổng quan — ${activeMerchant.name}`}
          subtitle={`Số liệu tổng hợp trực tiếp theo múi giờ Việt Nam · Cập nhật lúc ${lastUpdated || 'đang tải…'}`}
          actions={
            <>
              <div
                role="tablist"
                aria-label="Khoảng thời gian thống kê"
                className="inline-flex rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] p-0.5"
              >
                {([7, 30, 90] as DateRangeDays[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={rangeDays === d}
                    onClick={() => {
                      setLoading(true);
                      setRangeDays(d);
                    }}
                    className={`rounded-sm px-3 py-1 text-[13px] font-medium transition-colors ${
                      rangeDays === d
                        ? 'bg-[var(--ms-button-inverted)] text-[var(--ms-fg-on-inverted)]'
                        : 'text-[var(--ms-fg-subtle)] hover:text-[var(--ms-fg-base)]'
                    }`}
                  >
                    {d} ngày
                  </button>
                ))}
              </div>

              <MercurButton
                variant="secondary"
                size="md"
                onClick={() => void loadDashboard()}
                disabled={loading}
                data-testid="seller-overview-refresh"
              >
                <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </MercurButton>

              {can('MANAGE_CATALOG_STRUCTURE') && (
                <Link
                  href="/seller/catalog"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--ms-brand)] px-3.5 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[var(--ms-brand-hover)]"
                >
                  <Plus className="size-4" />
                  <span>Quản lý sản phẩm</span>
                </Link>
              )}
            </>
          }
        />

        <SellerWorkCenter key={activeMerchant.id + scopeVersion} merchant={activeMerchant.id} refreshTick={refreshTick} />

        {/* KPI Cards Row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => (
            <Link
              key={card.id}
              href={card.href}
              data-testid={`seller-kpi-${card.id}`}
              className="ms-card-interactive flex flex-col justify-between p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[var(--ms-fg-subtle)]">
                  {card.label}
                </span>
                <span className="flex size-8 items-center justify-center rounded-md bg-[var(--ms-bg-subtle)]">
                  {card.icon}
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-2">
                {loading && card.value === null ? (
                  <span className="text-[28px] font-semibold tabular-nums leading-9 text-[var(--ms-fg-muted)]">
                    —
                  </span>
                ) : card.error ? (
                  <span
                    data-testid={`seller-kpi-${card.id}-error`}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ms-fg-error)]"
                  >
                    <ExclamationCircle className="size-4" /> Không tải được
                  </span>
                ) : (
                  <span className="text-[28px] font-semibold tabular-nums leading-9 tracking-[-0.02em] text-[var(--ms-fg-base)]">
                    {card.value ?? 0}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px] text-[var(--ms-fg-muted)]">
                <span className="truncate">{card.detail}</span>
                <ArrowUpRightMini className="size-3.5 shrink-0 text-[var(--ms-fg-subtle)]" />
              </div>
            </Link>
          ))}
        </div>

        {/* Two-Column Mercur Dashboard Workspace */}
        <TwoColumnPage>
          <TwoColumnPage.Main>
            {/* Daily Valid Order Value Bar Chart (exact calendar buckets, no misleading line interpolation) */}
            <MercurContainer>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--ms-border-base)] px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[16px] font-semibold text-[var(--ms-fg-base)]">
                      Giá trị đơn hợp lệ ({rangeDays} ngày):{' '}
                      <span className="tabular-nums text-[var(--ms-brand)]" data-testid="seller-gmv-total">
                        {loading && !overview ? '—' : formatVnd(overview?.validOrderValueVnd ?? 0)}
                      </span>
                    </h2>
                    <MercurBadge tone="green">Hoa hồng 0%</MercurBadge>
                  </div>
                  <p className="mt-1 text-[13px] text-[var(--ms-fg-subtle)]">
                    Loại trừ đơn từ chối, hủy và hết hạn · Tổng hợp toàn bộ đơn trong kỳ ({overview?.validOrdersInPeriod ?? 0} đơn hợp lệ
                    {overview && overview.excludedOrdersInPeriod > 0
                      ? `, đã loại ${overview.excludedOrdersInPeriod} đơn hủy/từ chối/hết hạn`
                      : ''}
                    )
                    {overview && overview.negotiatedShippingOrdersInPeriod > 0
                      ? ` · Gồm ${overview.negotiatedShippingOrdersInPeriod} đơn có phí giao hàng đang thỏa thuận (chưa tính phí ship chưa chốt)`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="h-[260px] w-full px-4 py-4" data-testid="seller-daily-chart">
                {overviewError ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-[13px] text-[var(--ms-fg-error)]">
                    <ExclamationCircle className="size-5" />
                    <span>Không thể tải biểu đồ đơn hàng ({overviewError}).</span>
                    <MercurButton variant="secondary" size="sm" onClick={() => void loadDashboard()}>
                      Thử lại
                    </MercurButton>
                  </div>
                ) : !overview || overview.ordersInPeriod === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-[13px] text-[var(--ms-fg-muted)]">
                    Chưa có đơn hàng nào trong {rangeDays} ngày gần đây.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyChartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ms-border-base)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: 'var(--ms-fg-muted)' }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--ms-border-base)' }}
                        minTickGap={rangeDays === 90 ? 28 : 16}
                      />
                      <YAxis
                        tick={{ fontSize: 12, fill: 'var(--ms-fg-muted)' }}
                        tickLine={false}
                        axisLine={false}
                        width={62}
                        tickFormatter={(val: number) =>
                          val >= 1_000_000
                            ? `${(val / 1_000_000).toFixed(1)}tr`
                            : val >= 1_000
                              ? `${Math.round(val / 1_000)}k`
                              : `${val}`
                        }
                      />
                      <RechartsTooltip
                        cursor={{ fill: 'var(--ms-bg-subtle-hover)', opacity: 0.6 }}
                        contentStyle={{
                          backgroundColor: 'var(--ms-bg-base)',
                          borderColor: 'var(--ms-border-base)',
                          color: 'var(--ms-fg-base)',
                          borderRadius: 10,
                          boxShadow: 'var(--ms-elevation-flyout)',
                          fontSize: 13,
                        }}
                        labelFormatter={(_, payload) => {
                          const iso = payload?.[0]?.payload?.date;
                          return iso ? formatFullIsoDate(String(iso)) : '';
                        }}
                        formatter={(value, _name, item) => {
                          const vnd = Number(value ?? 0);
                          const cnt = item?.payload?.validOrdersCount ?? 0;
                          return [`${formatVnd(vnd)} (${cnt} đơn hợp lệ)`, 'Giá trị đơn hợp lệ'];
                        }}
                      />
                      <Bar
                        dataKey="validOrderValueVnd"
                        name="Giá trị đơn hợp lệ"
                        fill="var(--ms-brand)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </MercurContainer>

            {/* Recent Orders Table */}
            <MercurContainer>
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--ms-fg-base)]">
                    Đơn hàng gần đây
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--ms-fg-subtle)]">
                    Hiển thị tối đa 8 đơn mới nhất thuộc cửa hàng {activeMerchant.name}
                  </p>
                </div>
                <Link
                  href="/seller/orders"
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--ms-fg-interactive)] hover:text-[var(--ms-fg-interactive-hover)] hover:underline"
                >
                  <span>Xem tất cả</span>
                  <ArrowUpRightMini className="size-4" />
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[12px] font-semibold text-[var(--ms-fg-subtle)]">
                      <th className="px-5 py-3">Mã đơn</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Giá trị</th>
                      <th className="px-5 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ms-border-base)]">
                    {loading && !overview ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-[13px] text-[var(--ms-fg-muted)]">
                          Đang tải danh sách đơn hàng...
                        </td>
                      </tr>
                    ) : !overview || overview.recentOrders.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-[13px] text-[var(--ms-fg-muted)]">
                          Cửa hàng chưa có đơn hàng nào.
                        </td>
                      </tr>
                    ) : (
                      overview.recentOrders.map((o) => {
                        const meta = getOrderStatusMeta(o.status);
                        const terminal = isTerminalOrderStatus(o.status);
                        return (
                          <tr
                            key={o.id}
                            className="transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                          >
                            <td className="px-5 py-3.5 font-mono text-[13px] font-medium text-[var(--ms-fg-base)]">
                              {o.orderCode || o.id.slice(0, 8)}
                            </td>
                            <td className="px-4 py-3.5">
                              <MercurBadge tone={meta.mercurTone}>{meta.label}</MercurBadge>
                            </td>
                            <td className="px-4 py-3.5 text-right tabular-nums text-[14px] font-medium text-[var(--ms-fg-base)]">
                              {formatVnd(o.knownAmountVnd)}
                              {o.negotiatedShippingPending && (
                                <span className="mt-0.5 block text-[12px] font-normal text-[var(--ms-fg-muted)]">
                                  + Phí giao hàng đang thỏa thuận
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <Link
                                href={`/seller/orders/${o.id}`}
                                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] font-medium text-[var(--ms-fg-interactive)] transition-colors hover:bg-[var(--ms-bg-highlight)] hover:text-[var(--ms-fg-interactive-hover)]"
                              >
                                {terminal ? 'Xem chi tiết' : 'Xử lý'}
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
            {/* Status Breakdown — Full Vietnamese Labels Above Semantic Progress Bars (Zero Clipping) */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-5 py-4">
                <h2 className="text-[16px] font-semibold text-[var(--ms-fg-base)]">
                  Phân bổ trạng thái ({rangeDays} ngày)
                </h2>
                <p className="mt-0.5 text-[13px] text-[var(--ms-fg-subtle)]">
                  Tổng {overview?.ordersInPeriod ?? 0} đơn tạo trong kỳ
                </p>
              </div>
              <div className="px-5 py-4" data-testid="seller-status-breakdown">
                {statusRows.length === 0 ? (
                  <div className="py-8 text-center text-[13px] text-[var(--ms-fg-muted)]">
                    Chưa có dữ liệu trạng thái trong kỳ này.
                  </div>
                ) : (
                  <ul className="flex flex-col gap-3.5" aria-label="Phân bổ đơn hàng theo trạng thái">
                    {statusRows.map((row) => (
                      <li key={row.status} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-[13px]">
                          <span className="font-medium text-[var(--ms-fg-base)]">{row.label}</span>
                          <span className="shrink-0 tabular-nums text-[var(--ms-fg-subtle)]">
                            <strong className="font-semibold text-[var(--ms-fg-base)]">{row.count}</strong> đơn ({row.sharePct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--ms-bg-subtle)]">
                          <div
                            className="h-full rounded-full transition-[width] duration-200"
                            style={{ width: `${row.widthPct}%`, backgroundColor: row.color }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </MercurContainer>

            {/* Store Setup Checklist (S05) */}
            <MercurContainer>
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-4">
                <h2 className="text-[15px] font-semibold text-[var(--ms-fg-base)]">
                  Tiến độ thiết lập cửa hàng
                </h2>
                <MercurBadge tone={completedSetupCount === 3 ? 'green' : 'neutral'}>
                  {completedSetupCount}/3 mục
                </MercurBadge>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]" data-testid="seller-setup-checklist">
                {setupSteps.map((step) => (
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
                    <span className="text-[12px] font-medium text-[var(--ms-fg-muted)]">
                      {step.done ? 'Xong' : 'Cần làm'}
                    </span>
                  </Link>
                ))}
              </div>
            </MercurContainer>

            {/* Quick Actions */}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-5 py-4">
                <h2 className="text-[15px] font-semibold text-[var(--ms-fg-base)]">
                  Thao tác nhanh
                </h2>
              </div>
              <div className="flex flex-col divide-y divide-[var(--ms-border-base)]">
                {[
                  { label: 'Xử lý đơn hàng mới', href: '/seller/orders', icon: <ShoppingCart className="size-4" /> },
                  { label: 'Phản hồi nhu cầu quanh bạn', href: '/seller/needs', icon: <Sparkles className="size-4" /> },
                  { label: 'Cập nhật tồn kho chi nhánh', href: '/seller/inventory', icon: <Buildings className="size-4" /> },
                  { label: 'Xem khiếu nại đơn hàng', href: '/seller/support', icon: <ExclamationCircle className="size-4" /> },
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
