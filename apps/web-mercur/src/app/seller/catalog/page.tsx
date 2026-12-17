'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowPath,
  ArrowUpRightMini,
  ChevronRightMini,
  MagnifyingGlass,
  Plus,
} from '@medusajs/icons';
import { toast } from 'sonner';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
  type MercurBadgeTone,
} from '@/components/seller-core/page-layouts';

interface CatalogSummaryRow {
  id: string;
  type: 'PRODUCT' | 'SERVICE' | string;
  listingKind: 'STANDARD' | 'RESALE' | string;
  name: string;
  listingStatus?: string;
  version: number;
}

const STATUS_META: Record<string, { label: string; tone: MercurBadgeTone }> = {
  DRAFT: { label: 'Bản nháp', tone: 'neutral' },
  ACTIVE: { label: 'Đang mở bán', tone: 'green' },
  PAUSED: { label: 'Tạm ngưng', tone: 'orange' },
  ARCHIVED: { label: 'Đã lưu trữ', tone: 'red' },
};

function getStatusMeta(status?: string) {
  if (!status) return { label: 'Chưa xác định', tone: 'neutral' as MercurBadgeTone };
  return STATUS_META[status] || { label: status, tone: 'neutral' as MercurBadgeTone };
}

function getKindBadge(row: CatalogSummaryRow): { label: string; tone: MercurBadgeTone } {
  if (row.listingKind === 'RESALE') return { label: 'Đồ thanh lý', tone: 'purple' };
  if (row.type === 'SERVICE') return { label: 'Dịch vụ', tone: 'blue' };
  return { label: 'Sản phẩm', tone: 'neutral' };
}

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/products/product-list-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) wired to MerchantCatalogController.
 */
export default function SellerCatalogPage() {
  const { activeMerchant, scopeVersion, can } = useSeller();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [items, setItems] = useState<CatalogSummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [kindTab, setKindTab] = useState<string>(searchParams?.get('kind') || 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams?.get('status') || 'ALL');
  const [query, setQuery] = useState<string>(searchParams?.get('q') || '');

  const syncUrl = (next: { kind?: string; status?: string; q?: string }) => {
    const p = new URLSearchParams();
    const k = next.kind ?? kindTab;
    const s = next.status ?? statusFilter;
    const q = next.q ?? query;
    if (k && k !== 'ALL') p.set('kind', k);
    if (s && s !== 'ALL') p.set('status', s);
    if (q.trim()) p.set('q', q.trim());
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  useEffect(() => {
    const controller = new AbortController();
    sellerApi<CatalogSummaryRow[]>(activeMerchant.id, '/catalog-items', {
      signal: controller.signal,
    }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(res.error || `Không thể tải danh mục (HTTP ${res.status})`);
        setItems([]);
      } else {
        setError(null);
        setItems(Array.isArray(res.data) ? res.data : []);
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (kindTab === 'PRODUCT' && (it.type !== 'PRODUCT' || it.listingKind === 'RESALE')) return false;
      if (kindTab === 'SERVICE' && it.type !== 'SERVICE') return false;
      if (kindTab === 'RESALE' && it.listingKind !== 'RESALE') return false;
      if (statusFilter !== 'ALL' && it.listingStatus !== statusFilter) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, kindTab, statusFilter, query]);

  const runLifecycle = async (
    row: CatalogSummaryRow,
    action: 'publish' | 'pause' | 'activate' | 'archive'
  ) => {
    setBusyId(row.id);
    const res = await sellerApi(activeMerchant.id, `/catalog-items/${row.id}/${action}`, {
      method: 'POST',
      headers: { 'If-Match': `"v${row.version}"` },
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || `Không thể chuyển trạng thái (${res.status})`);
      return;
    }
    toast.success('Đã cập nhật trạng thái tin đăng.');
    setRefreshTick((t) => t + 1);
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-catalog-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Sản phẩm, Dịch vụ & Thanh lý"
          subtitle={`Quản lý toàn bộ danh mục của ${activeMerchant.name} (S17–S30).`}
          badge={<MercurBadge tone="neutral">{items.length} mặt hàng</MercurBadge>}
          actions={
            <>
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
              {can('MANAGE_CATALOG_STRUCTURE') && (
                <Link
                  href="/seller/catalog/new"
                  data-testid="seller-catalog-create-btn"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
                >
                  <Plus className="size-3.5" />
                  <span>Tạo mặt hàng mới</span>
                </Link>
              )}
            </>
          }
        />

        <MercurContainer>
          {/* Kind Tabs + Search + Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ms-border-base)] px-4 py-3">
            <div className="inline-flex rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] p-0.5">
              {[
                { key: 'ALL', label: 'Tất cả' },
                { key: 'PRODUCT', label: 'Sản phẩm' },
                { key: 'SERVICE', label: 'Dịch vụ' },
                { key: 'RESALE', label: 'Thanh lý' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setKindTab(t.key);
                    syncUrl({ kind: t.key });
                  }}
                  className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    kindTab === t.key
                      ? 'bg-[var(--ms-bg-base)] text-[var(--ms-fg-base)] shadow-sm'
                      : 'text-[var(--ms-fg-subtle)] hover:text-[var(--ms-fg-base)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px]">
                <MagnifyingGlass className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--ms-fg-muted)]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    syncUrl({ q: e.target.value });
                  }}
                  placeholder="Tìm tên mặt hàng..."
                  className="h-8 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] pl-8 pr-3 text-[13px] text-[var(--ms-fg-base)]"
                />
              </div>
              <select
                aria-label="Lọc trạng thái tin đăng"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  syncUrl({ status: e.target.value });
                }}
                className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
              >
                <option value="ALL">Mọi trạng thái</option>
                <option value="ACTIVE">Đang mở bán</option>
                <option value="DRAFT">Bản nháp</option>
                <option value="PAUSED">Tạm ngưng</option>
                <option value="ARCHIVED">Đã lưu trữ</option>
              </select>
            </div>
          </div>

          {error ? (
            <div className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">{error}</div>
          ) : loading ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Đang tải danh mục mặt hàng...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Chưa có mặt hàng nào khớp bộ lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[11px] font-medium uppercase tracking-wide text-[var(--ms-fg-muted)]">
                    <th className="px-5 py-2.5">Mặt hàng</th>
                    <th className="px-4 py-2.5">Phân loại</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5">Phiên bản</th>
                    <th className="px-5 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-border-base)]">
                  {filtered.map((row) => {
                    const st = getStatusMeta(row.listingStatus);
                    const kind = getKindBadge(row);
                    return (
                      <tr
                        key={row.id}
                        className="transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                      >
                        <td className="px-5 py-3">
                          <Link
                            href={`/seller/catalog/${row.id}`}
                            data-testid={`seller-catalog-row-${row.id}`}
                            className="font-medium text-[var(--ms-fg-base)] hover:text-[var(--ms-fg-interactive)] hover:underline"
                          >
                            {row.name}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <MercurBadge tone={kind.tone}>{kind.label}</MercurBadge>
                        </td>
                        <td className="px-4 py-3">
                          <MercurBadge tone={st.tone}>{st.label}</MercurBadge>
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] text-[var(--ms-fg-muted)]">
                          v{row.version}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {can('PUBLISH_CATALOG') && row.listingStatus === 'DRAFT' && (
                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => void runLifecycle(row, 'publish')}
                                className="rounded border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2 py-1 text-[11px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
                              >
                                Đăng bán
                              </button>
                            )}
                            {can('PUBLISH_CATALOG') && row.listingStatus === 'ACTIVE' && (
                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => void runLifecycle(row, 'pause')}
                                className="rounded border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2 py-1 text-[11px] font-medium text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)]"
                              >
                                Tạm ngưng
                              </button>
                            )}
                            {can('PUBLISH_CATALOG') && row.listingStatus === 'PAUSED' && (
                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => void runLifecycle(row, 'activate')}
                                className="rounded border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2 py-1 text-[11px] font-medium text-[var(--ms-brand)] hover:bg-[var(--ms-bg-base-hover)]"
                              >
                                Mở bán lại
                              </button>
                            )}
                            <Link
                              href={`/items/${row.id}`}
                              target="_blank"
                              title="Xem trên Storefront"
                              className="inline-flex items-center gap-0.5 text-[12px] text-[var(--ms-fg-subtle)] hover:text-[var(--ms-fg-base)]"
                            >
                              <ArrowUpRightMini className="size-4" />
                            </Link>
                            <Link
                              href={`/seller/catalog/${row.id}`}
                              className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[var(--ms-fg-interactive)] hover:underline"
                            >
                              <span>Chi tiết</span>
                              <ChevronRightMini className="size-4" />
                            </Link>
                          </div>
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
