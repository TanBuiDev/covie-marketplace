'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDownTray, ArrowPath, ExclamationCircle } from '@medusajs/icons';
import { toast } from '@/lib/notifications';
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
import { CANONICAL_ORDER_STATUSES, formatOrderStatusVi, getOrderStatusMeta } from '@/lib/order-status';
import { useSeller } from '@/components/seller-core/seller-context';
import { normalizeSellerList, sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurButton,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
  TwoColumnPage,
} from '@/components/seller-core/page-layouts';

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
  lowStockCount: number;
  dailySeries: Array<{
    date: string;
    ordersCount: number;
    validOrdersCount: number;
    completedOrdersCount: number;
    negotiatedShippingOrdersCount: number;
    validOrderValueVnd: number;
  }>;
  statusBreakdown: Array<{
    status: string;
    count: number;
    validOrderValueVnd: number;
    sharePct: number;
  }>;
}

interface InventoryRow {
  locationVariantId?: string;
  catalogItemId?: string;
  id?: string;
  itemName?: string;
  variantName?: string;
  locationName?: string;
  mode?: string;
  availableQuantity?: number | null;
  stockOnHand?: number | null;
}

function shortDate(iso: string) {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
}

function fullDate(iso: string) {
  const parts = iso.split('-');
  return parts.length === 3 ? `Ngày ${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

/**
 * Seller Analytics (S02, S03, S04, S62):
 * Backed directly by backend MerchantAnalyticsController (`/analytics/overview` & `/analytics/export.csv`)
 * so KPI, daily buckets, status breakdown, and CSV export are 100% synchronized even above 50 orders.
 */
export default function SellerAnalyticsPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [overview, setOverview] = useState<MerchantAnalyticsOverview | null>(null);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({ days: String(days) });
    if (statusFilter !== 'ALL') qs.set('status', statusFilter);

    Promise.all([
      sellerApi<MerchantAnalyticsOverview>(activeMerchant.id, `/analytics/overview?${qs.toString()}`, {
        signal: controller.signal,
      }),
      sellerApi<unknown>(activeMerchant.id, '/inventory', { signal: controller.signal }),
      sellerApi<Array<{ id: string; status?: string }>>(activeMerchant.id, '/catalog-items', {
        signal: controller.signal,
      }),
    ]).then(([ovRes, iRes, catRes]) => {
      if (controller.signal.aborted) return;
      if (!ovRes.ok || !ovRes.data) {
        setError(ovRes.error || `Không thể tải dữ liệu phân tích (HTTP ${ovRes.status})`);
        setOverview(null);
      } else {
        setError(null);
        setOverview(ovRes.data);
      }

      const iEnv = iRes.ok ? normalizeSellerList<InventoryRow>(iRes.data) : null;
      const rawInv = iEnv?.items || [];
      if (catRes.ok && Array.isArray(catRes.data)) {
        const usableIds = new Set(catRes.data.filter((c) => c.status !== 'ARCHIVED').map((c) => c.id));
        setInventory(rawInv.filter((r) => !r.catalogItemId || usableIds.has(r.catalogItemId)));
      } else {
        setInventory(rawInv);
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, days, statusFilter, refreshTick]);

  const chartSeries = useMemo(() => {
    if (!overview?.dailySeries) return [];
    return overview.dailySeries.map((b) => ({
      date: b.date,
      label: shortDate(b.date),
      validOrderValueVnd: b.validOrderValueVnd,
      ordersCount: b.ordersCount,
      validOrdersCount: b.validOrdersCount,
    }));
  }, [overview]);

  const lowStockItems = useMemo(
    () =>
      inventory.filter((row) => {
        if (row.mode && row.mode !== 'TRACKED') return false;
        const avail = row.availableQuantity ?? row.stockOnHand;
        return avail != null && avail <= 5;
      }),
    [inventory]
  );

  const exportCsv = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams({ days: String(days) });
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      const res = await fetch(
        `/api/v1/merchants/${encodeURIComponent(activeMerchant.id)}/analytics/export.csv?${qs.toString()}`,
        { credentials: 'include' }
      );
      if (!res.ok) {
        setError(`Không thể xuất CSV (HTTP ${res.status})`);
        return;
      }
      const totalRowsHeader = res.headers.get('X-Export-Total-Rows');
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `covie-seller-analytics-${activeMerchant.slug}-${days}d.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(
        totalRowsHeader !== null
          ? `Đã xuất đầy đủ ${totalRowsHeader} dòng dữ liệu sang CSV (không giới hạn 10.000 dòng).`
          : 'Đã xuất tệp CSV phân tích vận hành.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-analytics-page" className="flex flex-col gap-y-4">
        <MercurPageHeader
          title="Phân tích vận hành cửa hàng"
          subtitle="Tổng hợp trực tiếp toàn bộ đơn hàng trong kỳ từ hệ thống (đồng bộ bộ lọc với tệp xuất CSV streaming · Hoa hồng sàn 0%, thanh toán trực tiếp)."
          badge={
            overview?.locationRestricted ? (
              <MercurBadge tone="blue" data-testid="analytics-staff-scope-badge">
                Phạm vi chi nhánh được giao
              </MercurBadge>
            ) : undefined
          }
          actions={
            <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
              <select
                aria-label="Khoảng thời gian"
                value={days}
                onChange={(e) => {
                  setLoading(true);
                  setDays(Number(e.target.value) as 7 | 30 | 90);
                }}
                className="h-9 shrink-0 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] px-3 text-[13px] text-[var(--ms-fg-base)]"
              >
                <option value={7}>7 ngày qua</option>
                <option value={30}>30 ngày qua</option>
                <option value={90}>90 ngày qua</option>
              </select>
              <select
                aria-label="Lọc trạng thái"
                value={statusFilter}
                onChange={(e) => {
                  setLoading(true);
                  setStatusFilter(e.target.value);
                }}
                className="h-9 max-w-[200px] shrink-0 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] px-3 text-[13px] text-[var(--ms-fg-base)]"
              >
                <option value="ALL">Mọi trạng thái</option>
                {CANONICAL_ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {formatOrderStatusVi(st)}
                  </option>
                ))}
              </select>
              <MercurButton
                variant="secondary"
                size="md"
                onClick={() => void exportCsv()}
                disabled={exporting}
                className="shrink-0 whitespace-nowrap"
                data-testid="seller-analytics-export-csv"
              >
                <ArrowDownTray className="size-4" />
                <span>{exporting ? 'Đang xuất...' : 'Xuất CSV'}</span>
              </MercurButton>
              <MercurButton
                variant="secondary"
                size="md"
                className="shrink-0 whitespace-nowrap"
                onClick={() => {
                  setLoading(true);
                  setRefreshTick((t) => t + 1);
                }}
                disabled={loading}
              >
                <ArrowPath className={`size-4 ${loading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </MercurButton>
            </div>
          }
        />

        {error && (
          <div className="rounded-lg border border-[var(--ms-tag-red-border)] bg-[var(--ms-tag-red-bg)] px-4 py-3 text-[13px] text-[var(--ms-tag-red-text)]">
            <ExclamationCircle className="mr-1.5 inline size-4" />
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="ms-card p-5">
            <p className="text-[13px] font-medium text-[var(--ms-fg-subtle)]">
              Giá trị đơn hợp lệ ({days} ngày)
            </p>
            <p className="mt-2 text-[26px] font-semibold tabular-nums leading-8 text-[var(--ms-fg-base)]">
              {loading && !overview ? '—' : formatVnd(overview?.validOrderValueVnd ?? 0)}
            </p>
            <p className="mt-1.5 text-[12px] text-[var(--ms-fg-muted)]">
              Thanh toán trực tiếp cửa hàng (COD/CK) · Đã loại đơn hủy/từ chối/hết hạn
            </p>
          </div>
          <div className="ms-card p-5">
            <p className="text-[13px] font-medium text-[var(--ms-fg-subtle)]">
              Đơn hoàn tất / Tổng đơn kỳ
            </p>
            <p className="mt-2 text-[26px] font-semibold tabular-nums leading-8 text-[var(--ms-fg-base)]">
              {loading && !overview
                ? '—'
                : `${overview?.completedOrdersInPeriod ?? 0} / ${overview?.ordersInPeriod ?? 0}`}
            </p>
            <p className="mt-1.5 text-[12px] text-[var(--ms-fg-muted)]">
              Giá trị đơn hoàn tất: {formatVnd(overview?.completedOrderValueVnd ?? 0)}
            </p>
          </div>
          <div className="ms-card p-5">
            <p className="text-[13px] font-medium text-[var(--ms-fg-subtle)]">
              Hoa hồng &amp; Phí xử lý sàn
            </p>
            <p className="mt-2 text-[26px] font-semibold tabular-nums leading-8 text-[var(--ms-brand)]">
              0% · 0 ₫
            </p>
            <p className="mt-1.5 text-[12px] text-[var(--ms-fg-muted)]">
              Khách thanh toán trực tiếp, không thu hoa hồng trên đơn
            </p>
          </div>
          <div className="ms-card p-5">
            <p className="text-[13px] font-medium text-[var(--ms-fg-subtle)]">
              Cảnh báo tồn kho thấp (≤ 5)
            </p>
            <p className="mt-2 text-[26px] font-semibold tabular-nums leading-8 text-[var(--ms-fg-base)]">
              {loading && !overview ? '—' : (overview?.lowStockCount ?? lowStockItems.length)}
            </p>
            <p className="mt-1.5 text-[12px] text-[var(--ms-fg-muted)]">
              {overview?.negotiatedShippingOrdersInPeriod ?? 0} đơn có phí ship đang thỏa thuận
            </p>
          </div>
        </div>

        <TwoColumnPage>
          <TwoColumnPage.Main>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-5 py-4">
                <h2 className="text-[16px] font-semibold text-[var(--ms-fg-base)]">
                  Giá trị đơn hợp lệ theo ngày ({days} ngày)
                </h2>
                <p className="mt-0.5 text-[13px] text-[var(--ms-fg-subtle)]">
                  Đầy đủ {days} mốc ngày lịch (Asia/Ho_Chi_Minh) · Đơn vị ₫ chính xác từ máy chủ
                </p>
              </div>
              <div className="h-[280px] w-full px-4 py-4">
                {!overview || overview.ordersInPeriod === 0 ? (
                  <div className="flex h-full items-center justify-center text-[13px] text-[var(--ms-fg-muted)]">
                    Không có dữ liệu trong khoảng thời gian và bộ lọc đã chọn.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ms-border-base)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: 'var(--ms-fg-muted)' }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--ms-border-base)' }}
                        minTickGap={days === 90 ? 28 : 16}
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
                          return iso ? fullDate(String(iso)) : '';
                        }}
                        formatter={(value, _name, item) => [
                          `${formatVnd(Number(value ?? 0))} (${item?.payload?.validOrdersCount ?? 0} đơn hợp lệ)`,
                          'Giá trị đơn hợp lệ',
                        ]}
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

            {/* Detailed status breakdown table */}
            {overview && overview.statusBreakdown.length > 0 && (
              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-5 py-4">
                  <h2 className="text-[16px] font-semibold text-[var(--ms-fg-base)]">
                    Chi tiết theo trạng thái đơn hàng
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[12px] font-semibold text-[var(--ms-fg-subtle)]">
                        <th className="px-5 py-3">Trạng thái</th>
                        <th className="px-4 py-3 text-right">Số đơn</th>
                        <th className="px-4 py-3 text-right">Tỷ trọng</th>
                        <th className="px-5 py-3 text-right">Giá trị tính hợp lệ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ms-border-base)]">
                      {overview.statusBreakdown.map((s) => {
                        const meta = getOrderStatusMeta(s.status);
                        return (
                          <tr key={s.status} className="hover:bg-[var(--ms-bg-base-hover)]">
                            <td className="px-5 py-3">
                              <MercurBadge tone={meta.mercurTone}>{meta.label}</MercurBadge>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums font-medium text-[var(--ms-fg-base)]">
                              {s.count}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-[var(--ms-fg-subtle)]">
                              {s.sharePct}%
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums font-medium text-[var(--ms-fg-base)]">
                              {formatVnd(s.validOrderValueVnd)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </MercurContainer>
            )}
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            <MercurContainer>
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-4">
                <h2 className="text-[15px] font-semibold text-[var(--ms-fg-base)]">
                  Mặt hàng sắp hết tồn kho
                </h2>
                <Link
                  href="/seller/inventory"
                  className="text-[13px] font-medium text-[var(--ms-fg-interactive)] hover:underline"
                >
                  Cập nhật tồn
                </Link>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                {lowStockItems.length === 0 ? (
                  <p className="px-5 py-6 text-center text-[13px] text-[var(--ms-fg-muted)]">
                    Không có mặt hàng nào ở mức tồn thấp.
                  </p>
                ) : (
                  lowStockItems.slice(0, 8).map((item, idx) => (
                    <div
                      key={item.locationVariantId || item.id || idx}
                      className="flex items-center justify-between gap-2 px-5 py-3.5 text-[13px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[var(--ms-fg-base)]">
                          {item.itemName || 'Sản phẩm'}
                        </p>
                        <p className="truncate text-[12px] text-[var(--ms-fg-subtle)]">
                          {item.variantName || 'Mặc định'} · {item.locationName || 'Chi nhánh'}
                        </p>
                      </div>
                      <MercurBadge tone="orange">
                        Còn {item.availableQuantity ?? item.stockOnHand ?? 0}
                      </MercurBadge>
                    </div>
                  ))
                )}
              </div>
            </MercurContainer>
          </TwoColumnPage.Sidebar>
        </TwoColumnPage>
      </div>
    </SingleColumnPage>
  );
}
