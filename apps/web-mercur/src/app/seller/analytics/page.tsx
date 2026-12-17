'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDownTray, ArrowPath, ExclamationCircle } from '@medusajs/icons';
import {
  Area,
  AreaChart,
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

interface OrderRow {
  id: string;
  orderCode?: string;
  status: string;
  type?: string;
  createdAt?: string;
  pricing?: {
    total?: { amount?: number | null } | number | null;
    knownTotal?: { amount?: number | null } | number | null;
    subtotal?: { amount?: number | null } | number | null;
    shippingFeeType?: string | null;
  };
}

interface InventoryRow {
  locationVariantId?: string;
  id?: string;
  itemName?: string;
  variantName?: string;
  locationName?: string;
  availableQuantity?: number;
  stockQuantity?: number;
  reservedQuantity?: number;
}

function amt(v: { amount?: number | null } | number | null | undefined): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v && typeof v === 'object' && typeof v.amount === 'number') return v.amount;
  return null;
}

/**
 * Seller Analytics (S02, S03, S04, S62):
 * Built on Mercur Vendor primitives with OrbynAdmin chart layout reference.
 * Strictly follows POL-01 (0% commission), POL-02 (direct payment separation), and honest sample labeling.
 */
export default function SellerAnalyticsPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [isExactOrders, setIsExactOrders] = useState(true);
  const [loading, setLoading] = useState(true);
  const [fetchedAtMs, setFetchedAtMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      sellerApi<unknown>(activeMerchant.id, '/orders?limit=50', { signal: controller.signal }),
      sellerApi<unknown>(activeMerchant.id, '/inventory', { signal: controller.signal }),
    ]).then(([oRes, iRes]) => {
      if (controller.signal.aborted) return;
      if (!oRes.ok) {
        setError(oRes.error || `Không thể tải dữ liệu phân tích (HTTP ${oRes.status})`);
      } else {
        setError(null);
      }
      const oEnv = oRes.ok ? normalizeSellerList<OrderRow>(oRes.data, 50) : null;
      const iEnv = iRes.ok ? normalizeSellerList<InventoryRow>(iRes.data) : null;
      setOrders(oEnv?.items || []);
      setIsExactOrders(oEnv?.isExactTotal ?? true);
      setInventory(iEnv?.items || []);
      setFetchedAtMs(Date.now());
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  const { filtered, validGmv, completedCount, negotiatedCount, chartSeries } = useMemo(() => {
    const cutoff = fetchedAtMs > 0 ? fetchedAtMs - days * 24 * 60 * 60 * 1000 : 0;
    const excluded = new Set([
      'CANCELLED_BY_BUYER',
      'CANCELLED_BY_MERCHANT',
      'CANCELLED_BEFORE_CONFIRMATION',
      'REJECTED',
      'EXPIRED',
    ]);
    const list = orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (o.createdAt && cutoff > 0) {
        const t = new Date(o.createdAt).getTime();
        if (!Number.isNaN(t) && t < cutoff) return false;
      }
      return true;
    });

    let gmv = 0;
    let completed = 0;
    let negotiated = 0;
    const byDay = new Map<string, { date: string; gmvK: number; count: number }>();

    for (const o of list) {
      if (o.status === 'COMPLETED') completed += 1;
      const t = amt(o.pricing?.total);
      const k = amt(o.pricing?.knownTotal) ?? amt(o.pricing?.subtotal) ?? 0;
      if (o.pricing?.shippingFeeType === 'NEGOTIATED' && t == null) negotiated += 1;
      const val = !excluded.has(o.status) ? (t ?? k) : 0;
      gmv += val;

      const dKey = o.createdAt
        ? new Date(o.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
        : 'Khác';
      const cur = byDay.get(dKey) || { date: dKey, gmvK: 0, count: 0 };
      cur.gmvK += Math.round(val / 1000);
      cur.count += 1;
      byDay.set(dKey, cur);
    }

    return {
      filtered: list,
      validGmv: gmv,
      completedCount: completed,
      negotiatedCount: negotiated,
      chartSeries: Array.from(byDay.values()).reverse(),
    };
  }, [orders, days, statusFilter, fetchedAtMs]);

  const lowStockItems = useMemo(
    () =>
      inventory.filter((row) => {
        const avail = row.availableQuantity ?? row.stockQuantity ?? 999;
        return avail <= 5;
      }),
    [inventory]
  );

  const csvSafeCell = (raw: unknown): string => {
    const s = String(raw ?? '');
    const neutralized = /^[\t\r=+\-@]/.test(s) ? `'${s}` : s;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  const exportCsv = () => {
    const header = 'order_code,status,type,known_value_vnd,shipping_type,created_at\n';
    const body = filtered
      .map((o) => {
        const val = amt(o.pricing?.total) ?? amt(o.pricing?.knownTotal) ?? amt(o.pricing?.subtotal) ?? 0;
        return [
          o.orderCode || o.id,
          o.status,
          o.type || 'PRODUCT',
          val,
          o.pricing?.shippingFeeType || '',
          o.createdAt || '',
        ]
          .map(csvSafeCell)
          .join(',');
      })
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `covie-seller-analytics-${activeMerchant.slug}-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-analytics-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Phân tích vận hành cửa hàng"
          subtitle={`Báo cáo trực tiếp theo bộ lọc (${isExactOrders ? 'toàn bộ đơn đã tải' : 'mẫu 50 đơn gần nhất'}) · Chính sách 0% hoa hồng, không payout sàn (POL-01/02).`}
          actions={
            <>
              <select
                aria-label="Khoảng thời gian"
                value={days}
                onChange={(e) => setDays(Number(e.target.value) as 7 | 30 | 90)}
                className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
              >
                <option value={7}>7 ngày qua</option>
                <option value={30}>30 ngày qua</option>
                <option value={90}>90 ngày qua</option>
              </select>
              <select
                aria-label="Lọc trạng thái"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
              >
                <option value="ALL">Mọi trạng thái</option>
                <option value="COMPLETED">Hoàn tất</option>
                <option value="PENDING_CONFIRMATION">Chờ xác nhận</option>
                <option value="CONFIRMED">Đã xác nhận</option>
              </select>
              <button
                type="button"
                onClick={exportCsv}
                data-testid="seller-analytics-export-csv"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
              >
                <ArrowDownTray className="size-3.5" />
                <span>Xuất CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRefreshTick((t) => t + 1);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
              >
                <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            </>
          }
        />

        {error && (
          <div className="rounded-lg border border-[var(--ms-tag-red-border)] bg-[var(--ms-tag-red-bg)] px-4 py-3 text-[13px] text-[var(--ms-tag-red-text)]">
            <ExclamationCircle className="mr-1.5 inline size-4" />
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="ms-card p-4">
            <p className="text-[12px] text-[var(--ms-fg-subtle)]">Giá trị đơn hợp lệ ({days} ngày)</p>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-[var(--ms-fg-base)]">
              {loading ? '—' : formatVnd(validGmv)}
            </p>
            <p className="mt-1 text-[11px] text-[var(--ms-fg-muted)]">
              Thanh toán trực tiếp cửa hàng (COD/CK)
            </p>
          </div>
          <div className="ms-card p-4">
            <p className="text-[12px] text-[var(--ms-fg-subtle)]">Đơn hoàn tất / Tổng đơn kỳ</p>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-[var(--ms-fg-base)]">
              {loading ? '—' : `${completedCount} / ${filtered.length}`}
            </p>
            <p className="mt-1 text-[11px] text-[var(--ms-fg-muted)]">
              Hoàn tất đơn ≠ xác nhận thu tiền trực tiếp
            </p>
          </div>
          <div className="ms-card p-4">
            <p className="text-[12px] text-[var(--ms-fg-subtle)]">Hoa hồng &amp; Phí xử lý sàn</p>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-[var(--ms-brand)]">
              0% · 0 ₫
            </p>
            <p className="mt-1 text-[11px] text-[var(--ms-fg-muted)]">
              Chính sách POL-01 · Không chi trả payout sàn
            </p>
          </div>
          <div className="ms-card p-4">
            <p className="text-[12px] text-[var(--ms-fg-subtle)]">Cảnh báo tồn kho thấp (≤ 5)</p>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-[var(--ms-fg-base)]">
              {loading ? '—' : lowStockItems.length}
            </p>
            <p className="mt-1 text-[11px] text-[var(--ms-fg-muted)]">
              {negotiatedCount} đơn có phí ship đang thỏa thuận
            </p>
          </div>
        </div>

        <TwoColumnPage>
          <TwoColumnPage.Main>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Xu hướng giá trị đơn theo ngày (nghìn ₫)
                </h2>
              </div>
              <div className="h-[260px] w-full px-4 py-4">
                {chartSeries.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-[13px] text-[var(--ms-fg-muted)]">
                    Không có dữ liệu trong khoảng thời gian đã chọn.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries}>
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
                        fill="#047857"
                        fillOpacity={0.18}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </MercurContainer>
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            <MercurContainer>
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Mặt hàng sắp hết tồn kho
                </h2>
                <Link
                  href="/seller/inventory"
                  className="text-[12px] font-medium text-[var(--ms-fg-interactive)] hover:underline"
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
                      className="flex items-center justify-between gap-2 px-5 py-3 text-[13px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[var(--ms-fg-base)]">
                          {item.itemName || 'Sản phẩm'}
                        </p>
                        <p className="truncate text-[11px] text-[var(--ms-fg-subtle)]">
                          {item.variantName || 'Mặc định'} · {item.locationName || 'Chi nhánh'}
                        </p>
                      </div>
                      <MercurBadge tone="orange">
                        Còn {item.availableQuantity ?? item.stockQuantity ?? 0}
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
