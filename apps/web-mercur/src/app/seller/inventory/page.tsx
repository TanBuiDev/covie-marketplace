'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowPath, MagnifyingGlass } from '@medusajs/icons';
import { toast } from 'sonner';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface InventoryRow {
  locationVariantId: string;
  catalogItemId: string;
  itemName: string;
  variantId: string;
  variantName: string;
  locationId: string;
  locationName: string;
  mode: 'TRACKED' | 'UNTRACKED' | string;
  stockOnHand: number | null;
  reservedQuantity: number | null;
  availableQuantity: number | null;
  version: number;
}

type MovementType =
  | 'STOCK_IN'
  | 'STOCK_OUT'
  | 'RESERVE'
  | 'RELEASE_RESERVATION'
  | 'SALE'
  | 'ADJUSTMENT_IN'
  | 'ADJUSTMENT_OUT';

interface MovementRow {
  id: string;
  locationVariantId: string;
  catalogItemId: string;
  itemName: string;
  variantId: string;
  variantName: string;
  locationId: string;
  locationName: string;
  movementType: MovementType;
  quantity: number;
  orderId?: string | null;
  reasonCode?: string | null;
  note?: string | null;
  actorUserId?: string | null;
  actorDisplayName: string;
  createdAt: string;
}

interface MovementPage {
  items: MovementRow[];
  page: number;
  size: number;
  totalElements: number;
  hasMore: boolean;
  restrictedByAssignedLocations: boolean;
}

const MOVEMENT_META: Record<
  MovementType,
  { label: string; tone: 'green' | 'orange' | 'blue' | 'neutral' | 'purple' | 'red'; sign: '+' | '-' }
> = {
  STOCK_IN: { label: 'Nhập kho', tone: 'green', sign: '+' },
  STOCK_OUT: { label: 'Xuất kho', tone: 'orange', sign: '-' },
  RESERVE: { label: 'Giữ chỗ đơn hàng', tone: 'blue', sign: '-' },
  RELEASE_RESERVATION: { label: 'Giải phóng giữ chỗ', tone: 'neutral', sign: '+' },
  SALE: { label: 'Xuất bán', tone: 'purple', sign: '-' },
  ADJUSTMENT_IN: { label: 'Điều chỉnh tăng', tone: 'green', sign: '+' },
  ADJUSTMENT_OUT: { label: 'Điều chỉnh giảm', tone: 'red', sign: '-' },
};

// Clearing a number input is not an instruction to erase stock. Do not round large input values before they reach the API.
function parseStockQuantity(raw: string): number | null {
  if (raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

const MOVEMENT_REASON_LABELS: Record<string, string> = {
  MANUAL_ADJUSTMENT: 'Cập nhật thủ công',
  SUPPLIER_IN: 'Nhập từ nhà cung cấp',
  COUNT_ADJUST: 'Kiểm kê kho',
  DAMAGED: 'Hư hỏng / hủy',
};

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/inventory/inventory-list-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) wired to MerchantInventoryController (S31–S36).
 */
export default function SellerInventoryPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [lowOnly, setLowOnly] = useState(false);
  const [draftQty, setDraftQty] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [activeTab, setActiveTab] = useState<'balances' | 'movements'>('balances');
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [movementTotal, setMovementTotal] = useState(0);
  const [movementPage, setMovementPage] = useState(0);
  const [movementHasMore, setMovementHasMore] = useState(false);
  const [movementLocationFilter, setMovementLocationFilter] = useState('ALL');
  const [movementTypeFilter, setMovementTypeFilter] = useState<'ALL' | MovementType>('ALL');
  const [movementLoading, setMovementLoading] = useState(false);
  const [movementError, setMovementError] = useState<string | null>(null);
  const [restrictedByLocation, setRestrictedByLocation] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      sellerApi<InventoryRow[]>(activeMerchant.id, '/inventory', {
        signal: controller.signal,
      }),
      sellerApi<Array<{ id: string; status?: string }>>(activeMerchant.id, '/catalog-items', {
        signal: controller.signal,
      }),
    ]).then(([invRes, catRes]) => {
      if (controller.signal.aborted) return;
      if (!invRes.ok) {
        setError(invRes.error || `Không thể tải tồn kho (HTTP ${invRes.status})`);
        setRows([]);
      } else {
        setError(null);
        const rawRows = Array.isArray(invRes.data) ? invRes.data : [];
        if (catRes.ok && Array.isArray(catRes.data)) {
          const usableCatalogIds = new Set(
            catRes.data.filter((c) => c.status !== 'ARCHIVED').map((c) => c.id)
          );
          setRows(rawRows.filter((r) => usableCatalogIds.has(r.catalogItemId)));
        } else {
          setRows(rawRows);
        }
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  useEffect(() => {
    if (activeTab !== 'movements') return;
    let active = true;
    const controller = new AbortController();
    const qs = new URLSearchParams({
      page: String(movementPage),
      size: '20',
    });
    if (movementLocationFilter !== 'ALL') qs.set('locationId', movementLocationFilter);
    if (movementTypeFilter !== 'ALL') qs.set('movementType', movementTypeFilter);

    sellerApi<MovementPage>(activeMerchant.id, `/inventory/movements?${qs.toString()}`, {
      signal: controller.signal,
    }).then((res) => {
      if (!active || controller.signal.aborted) return;
      if (!res.ok || !res.data) {
        setMovementError(res.error || `Không thể tải lịch sử biến động (HTTP ${res.status})`);
        setMovements([]);
      } else {
        setMovementError(null);
        setMovements(res.data.items || []);
        setMovementTotal(res.data.totalElements ?? 0);
        setMovementHasMore(Boolean(res.data.hasMore));
        setRestrictedByLocation(Boolean(res.data.restrictedByAssignedLocations));
      }
      setMovementLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    activeMerchant.id,
    scopeVersion,
    refreshTick,
    activeTab,
    movementPage,
    movementLocationFilter,
    movementTypeFilter,
  ]);

  const locationOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      if (r.locationId && r.locationName) map.set(r.locationId, r.locationName);
    }
    return Array.from(map.entries());
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (locationFilter !== 'ALL' && r.locationId !== locationFilter) return false;
      if (lowOnly) {
        const avail = r.availableQuantity ?? r.stockOnHand ?? 999;
        if (r.mode !== 'TRACKED' || avail > 5) return false;
      }
      if (q) {
        const hay = `${r.itemName} ${r.variantName} ${r.locationName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, query, locationFilter, lowOnly]);

  const handleSetStock = async (row: InventoryRow) => {
    const nextQty = parseStockQuantity(draftQty[row.locationVariantId] ?? String(row.stockOnHand ?? ''));
    if (nextQty === null) {
      toast.error('Số lượng tồn kho phải là số nguyên ≥ 0.');
      return;
    }
    setBusyId(row.locationVariantId);
    const res = await sellerApi(
      activeMerchant.id,
      `/inventory/${encodeURIComponent(row.locationVariantId)}/set-stock`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: {
          stockOnHand: nextQty,
          reasonCode: 'MANUAL_ADJUSTMENT',
          note: 'Cập nhật từ Kênh người bán CoVie',
        },
      }
    );
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || `Không thể cập nhật tồn kho (${res.status})`);
      return;
    }
    toast.success(`Đã đặt tồn kho "${row.itemName}" = ${nextQty}.`);
    setRefreshTick((t) => t + 1);
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-inventory-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Quản lý tồn kho theo chi nhánh"
          subtitle="Theo dõi chính xác số lượng hiện có, đang giữ chỗ và khả dụng (không giả lập số giữ chỗ · S31–S36)."
          badge={<MercurBadge tone="neutral">{rows.length} dòng tồn kho</MercurBadge>}
          actions={
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'movements') {
                  setMovementLoading(true);
                } else {
                  setLoading(true);
                }
                setRefreshTick((t) => t + 1);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowPath
                className={`size-3.5 ${(activeTab === 'movements' ? movementLoading : loading) ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </button>
          }
        />

        <div
          role="tablist"
          aria-label="Chế độ xem tồn kho"
          className="inline-flex w-fit items-center gap-1 rounded-lg border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'balances'}
            data-testid="inventory-tab-balances"
            onClick={() => setActiveTab('balances')}
            className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
              activeTab === 'balances'
                ? 'bg-[var(--ms-brand)] text-white'
                : 'text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)] hover:text-[var(--ms-fg-base)]'
            }`}
          >
            Tồn kho hiện tại
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'movements'}
            data-testid="inventory-tab-movements"
            onClick={() => {
              setMovementLoading(true);
              setActiveTab('movements');
            }}
            className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
              activeTab === 'movements'
                ? 'bg-[var(--ms-brand)] text-white'
                : 'text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)] hover:text-[var(--ms-fg-base)]'
            }`}
          >
            Lịch sử biến động
          </button>
        </div>

        {activeTab === 'balances' ? (
        <MercurContainer>
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ms-border-base)] px-4 py-3">
            <div className="relative min-w-[200px] flex-1">
              <MagnifyingGlass className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--ms-fg-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm theo sản phẩm, biến thể, chi nhánh..."
                className="h-8 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] pl-8 pr-3 text-[13px] text-[var(--ms-fg-base)]"
              />
            </div>

            {locationOptions.length > 0 && (
              <select
                aria-label="Lọc theo chi nhánh"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
              >
                <option value="ALL">Tất cả chi nhánh</option>
                {locationOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-[var(--ms-fg-subtle)]">
              <input
                type="checkbox"
                checked={lowOnly}
                onChange={(e) => setLowOnly(e.target.checked)}
              />
              <span>Chỉ xem tồn thấp (≤ 5)</span>
            </label>
          </div>

          {error ? (
            <div className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">{error}</div>
          ) : loading ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Đang tải dữ liệu tồn kho...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Không có dòng tồn kho nào khớp bộ lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[11px] font-medium uppercase tracking-wide text-[var(--ms-fg-muted)]">
                    <th className="px-5 py-2.5">Sản phẩm &amp; Biến thể</th>
                    <th className="px-4 py-2.5">Chi nhánh</th>
                    <th className="px-4 py-2.5">Chế độ</th>
                    <th className="px-4 py-2.5 text-right">Đang giữ</th>
                    <th className="px-4 py-2.5 text-right">Khả dụng</th>
                    <th className="px-5 py-2.5 text-right">Đặt tồn thực tế</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-border-base)]">
                  {filtered.map((row) => {
                    const isTracked = row.mode === 'TRACKED';
                    const draft = draftQty[row.locationVariantId] ?? String(row.stockOnHand ?? '');
                    const invalidDraft = parseStockQuantity(draft) === null;
                    const isLow = isTracked && (row.availableQuantity ?? 0) <= 5;
                    return (
                      <tr
                        key={row.locationVariantId}
                        className="transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                      >
                        <td className="px-5 py-3">
                          <Link
                            href={`/seller/catalog/${row.catalogItemId}`}
                            className="font-medium text-[var(--ms-fg-base)] hover:text-[var(--ms-fg-interactive)] hover:underline"
                          >
                            {row.itemName}
                          </Link>
                          <p className="text-[11px] text-[var(--ms-fg-subtle)]">
                            {row.variantName}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[12px] text-[var(--ms-fg-subtle)]">
                          {row.locationName}
                        </td>
                        <td className="px-4 py-3">
                          <MercurBadge tone={isTracked ? (isLow ? 'orange' : 'blue') : 'neutral'}>
                            {isTracked ? (isLow ? 'Tồn thấp' : 'Theo dõi kho') : 'Không giới hạn'}
                          </MercurBadge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[12px] tabular-nums text-[var(--ms-fg-subtle)]">
                          {isTracked ? (row.reservedQuantity ?? 0) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[12px] font-semibold tabular-nums text-[var(--ms-fg-base)]">
                          {isTracked ? (row.availableQuantity ?? 0) : '∞'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {isTracked ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Đặt tồn kho cho ${row.itemName}`}
                                value={draft}
                                step={1}
                                max={Number.MAX_SAFE_INTEGER}
                                aria-invalid={invalidDraft}
                                onChange={(e) =>
                                  setDraftQty((prev) => ({
                                    ...prev,
                                    [row.locationVariantId]: e.target.value,
                                  }))
                                }
                                className="h-7 w-20 rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2 text-right font-mono text-[12px] text-[var(--ms-fg-base)]"
                              />
                              <button
                                type="button"
                                disabled={busyId === row.locationVariantId || invalidDraft}
                                onClick={() => void handleSetStock(row)}
                                className="inline-flex h-7 items-center rounded bg-[var(--ms-brand)] px-2.5 text-[11px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
                              >
                                Lưu
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[var(--ms-fg-muted)]">Không cần nhập</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </MercurContainer>
        ) : (
        <MercurContainer data-testid="inventory-movements-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ms-border-base)] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {locationOptions.length > 0 && (
                <select
                  aria-label="Lọc biến động theo chi nhánh"
                  data-testid="movement-location-filter"
                  value={movementLocationFilter}
                  onChange={(e) => {
                    setMovementLoading(true);
                    setMovementPage(0);
                    setMovementLocationFilter(e.target.value);
                  }}
                  className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
                >
                  <option value="ALL">Tất cả chi nhánh được phân quyền</option>
                  {locationOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Lọc theo loại biến động"
                data-testid="movement-type-filter"
                value={movementTypeFilter}
                onChange={(e) => {
                  setMovementLoading(true);
                  setMovementPage(0);
                  setMovementTypeFilter(e.target.value as 'ALL' | MovementType);
                }}
                className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
              >
                <option value="ALL">Tất cả loại biến động</option>
                {(Object.keys(MOVEMENT_META) as MovementType[]).map((t) => (
                  <option key={t} value={t}>
                    {MOVEMENT_META[t].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-[12px] text-[var(--ms-fg-subtle)]">
              {restrictedByLocation && (
                <MercurBadge tone="blue">Phạm vi chi nhánh được giao</MercurBadge>
              )}
              <span>{movementTotal} lượt ghi nhận</span>
            </div>
          </div>

          {movementError ? (
            <div role="alert" className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">
              {movementError}
            </div>
          ) : movementLoading ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Đang tải lịch sử biến động tồn kho...
            </div>
          ) : movements.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Chưa có biến động tồn kho nào phù hợp với bộ lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[11px] font-medium uppercase tracking-wide text-[var(--ms-fg-muted)]">
                    <th className="px-5 py-2.5">Thời gian</th>
                    <th className="px-4 py-2.5">Sản phẩm &amp; Chi nhánh</th>
                    <th className="px-4 py-2.5">Loại biến động</th>
                    <th className="px-4 py-2.5 text-right">Số lượng</th>
                    <th className="px-4 py-2.5">Người thực hiện</th>
                    <th className="px-5 py-2.5">Ghi chú / Đơn hàng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-border-base)]">
                  {movements.map((m) => {
                    const meta = MOVEMENT_META[m.movementType] ?? {
                      label: 'Biến động kho',
                      tone: 'neutral' as const,
                      sign: '+' as const,
                    };
                    const reasonLabel = m.reasonCode
                      ? MOVEMENT_REASON_LABELS[m.reasonCode] ?? 'Thao tác hệ thống'
                      : null;
                    return (
                      <tr
                        key={m.id}
                        data-testid={`movement-row-${m.id}`}
                        className="transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                      >
                        <td className="whitespace-nowrap px-5 py-3 text-[12px] tabular-nums text-[var(--ms-fg-subtle)]">
                          {new Date(m.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/seller/catalog/${m.catalogItemId}`}
                            className="font-medium text-[var(--ms-fg-base)] hover:text-[var(--ms-fg-interactive)] hover:underline"
                          >
                            {m.itemName}
                          </Link>
                          <p className="text-[11px] text-[var(--ms-fg-subtle)]">
                            {m.variantName} · {m.locationName}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <MercurBadge tone={meta.tone}>{meta.label}</MercurBadge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[12px] font-semibold tabular-nums text-[var(--ms-fg-base)]">
                          {meta.sign}
                          {m.quantity}
                        </td>
                        <td className="px-4 py-3 text-[12px] text-[var(--ms-fg-base)]">
                          {m.actorDisplayName}
                        </td>
                        <td className="px-5 py-3 text-[12px] text-[var(--ms-fg-subtle)]">
                          {m.note || reasonLabel || '—'}
                          {m.orderId && (
                            <span className="ml-2 inline-block">
                              <Link
                                href={`/seller/orders/${m.orderId}`}
                                className="font-medium text-[var(--ms-fg-interactive)] hover:underline"
                              >
                                Xem đơn
                              </Link>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {(movementPage > 0 || movementHasMore) && (
                <div className="flex items-center justify-between border-t border-[var(--ms-border-base)] px-5 py-3 text-[12px] text-[var(--ms-fg-subtle)]">
                  <span>Trang {movementPage + 1}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={movementPage === 0}
                      onClick={() => {
                        setMovementLoading(true);
                        setMovementPage((p) => Math.max(0, p - 1));
                      }}
                      className="rounded border border-[var(--ms-border-base)] px-2.5 py-1 text-[12px] disabled:opacity-40"
                    >
                      Trang trước
                    </button>
                    <button
                      type="button"
                      disabled={!movementHasMore}
                      onClick={() => {
                        setMovementLoading(true);
                        setMovementPage((p) => p + 1);
                      }}
                      className="rounded border border-[var(--ms-border-base)] px-2.5 py-1 text-[12px] disabled:opacity-40"
                    >
                      Trang sau
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </MercurContainer>
        )}
      </div>
    </SingleColumnPage>
  );
}
