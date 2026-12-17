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
    const raw = draftQty[row.locationVariantId];
    const nextQty = Number(raw ?? row.stockOnHand ?? 0);
    if (!Number.isInteger(nextQty) || nextQty < 0) {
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
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          }
        />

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
                                value={
                                  draftQty[row.locationVariantId] ?? String(row.stockOnHand ?? 0)
                                }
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
                                disabled={busyId === row.locationVariantId}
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
      </div>
    </SingleColumnPage>
  );
}
