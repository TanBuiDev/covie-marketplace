'use client';

import { NotificationSlot } from '@/components/enterprise/NotificationHost';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowPath,
  ArrowUpTray,
  ArrowUpRightMini,
  ChevronRightMini,
  MagnifyingGlass,
  Plus,
  XMark,
} from '@medusajs/icons';
import { toast } from '@/lib/notifications';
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

interface BulkImportRowResult {
  rowNumber: number;
  valid: boolean;
  name: string;
  error?: string | null;
  createdItemId?: string | null;
}

interface BulkPreviewResult {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: BulkImportRowResult[];
}

interface BulkConfirmResult {
  totalRows: number;
  createdCount: number;
  failedCount: number;
  rowResults: BulkImportRowResult[];
}

interface BulkEditResult {
  totalRequested: number;
  succeededCount: number;
  failedCount: number;
}

const STATUS_META: Record<string, { label: string; tone: MercurBadgeTone }> = {
  DRAFT: { label: 'Bản nháp', tone: 'neutral' },
  ACTIVE: { label: 'Đang mở bán', tone: 'green' },
  PAUSED: { label: 'Tạm ngưng', tone: 'orange' },
  ARCHIVED: { label: 'Đã lưu trữ', tone: 'red' },
  DELETED: { label: 'Đã lưu trữ', tone: 'red' },
};

function getStatusMeta(status?: string) {
  if (!status) return { label: 'Chưa xác định', tone: 'neutral' as MercurBadgeTone };
  return STATUS_META[status] || { label: 'Đang xử lý', tone: 'neutral' as MercurBadgeTone };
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

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [previewResult, setPreviewResult] = useState<BulkPreviewResult | null>(null);
  const [confirmResult, setConfirmResult] = useState<BulkConfirmResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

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

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 100 ? prev : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const visibleIds = filtered.map((r) => r.id).slice(0, 100);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const runBulkAction = async (action: 'ACTIVATE' | 'PAUSE' | 'ARCHIVE') => {
    if (selectedIds.length === 0 || bulkBusy) return;
    if (selectedIds.length > 100) {
      toast.error('Chỉ hỗ trợ thao tác tối đa 100 mặt hàng mỗi lần.');
      return;
    }
    setBulkBusy(true);
    const res = await sellerApi<BulkEditResult>(activeMerchant.id, '/catalog-items/bulk-edit', {
      method: 'POST',
      body: { itemIds: selectedIds, action },
    });
    setBulkBusy(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || `Không thể cập nhật hàng loạt (${res.status})`);
      return;
    }
    toast.success(
      `Đã cập nhật ${res.data.succeededCount}/${res.data.totalRequested} mặt hàng${
        res.data.failedCount > 0 ? ` (${res.data.failedCount} mục không đạt điều kiện trạng thái)` : ''
      }.`
    );
    setSelectedIds([]);
    setRefreshTick((t) => t + 1);
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch(
        `/api/v1/merchants/${encodeURIComponent(activeMerchant.id)}/catalog-items/import/template`,
        { credentials: 'include' }
      );
      if (!res.ok) {
        toast.error(`Không thể tải file mẫu (${res.status})`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'covie-catalog-import-template.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Không thể kết nối máy chủ để tải CSV mẫu.');
    }
  };

  const handlePreviewCsv = async () => {
    if (!csvText.trim()) {
      setImportError('Vui lòng chọn tệp CSV hoặc dán nội dung CSV trước khi kiểm tra.');
      return;
    }
    setImportBusy(true);
    setImportError(null);
    setConfirmResult(null);
    const res = await sellerApi<BulkPreviewResult>(
      activeMerchant.id,
      '/catalog-items/import/preview',
      { method: 'POST', body: { csvContent: csvText } }
    );
    setImportBusy(false);
    if (!res.ok || !res.data) {
      setPreviewResult(null);
      setImportError(res.error || `Kiểm tra CSV thất bại (${res.status})`);
      return;
    }
    setPreviewResult(res.data);
  };

  const handleConfirmCsv = async () => {
    if (!csvText.trim()) return;
    setImportBusy(true);
    setImportError(null);
    const res = await sellerApi<BulkConfirmResult>(
      activeMerchant.id,
      '/catalog-items/import/confirm',
      { method: 'POST', body: { csvContent: csvText } }
    );
    setImportBusy(false);
    if (!res.ok || !res.data) {
      setImportError(res.error || `Không thể nhập hàng loạt (${res.status})`);
      return;
    }
    setConfirmResult(res.data);
    toast.success(`Đã tạo ${res.data.createdCount}/${res.data.totalRows} mặt hàng ở trạng thái nháp.`);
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
                <>
                  <button
                    type="button"
                    data-testid="seller-catalog-bulk-import-open"
                    onClick={() => {
                      setImportOpen(true);
                      setImportError(null);
                      setConfirmResult(null);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
                  >
                    <ArrowUpTray className="size-3.5" />
                    <span>Nhập hàng loạt (CSV)</span>
                  </button>
                  <Link
                    href="/seller/catalog/new"
                    data-testid="seller-catalog-create-btn"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
                  >
                    <Plus className="size-3.5" />
                    <span>Tạo mặt hàng mới</span>
                  </Link>
                </>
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

          {selectedIds.length > 0 && can('PUBLISH_CATALOG') && (
            <div
              data-testid="seller-catalog-bulk-bar"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] px-4 py-2.5"
            >
              <span className="text-[12px] font-medium text-[var(--ms-fg-base)]">
                Đã chọn {selectedIds.length}/100 mặt hàng
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  data-testid="bulk-edit-activate"
                  onClick={() => void runBulkAction('ACTIVATE')}
                  className="rounded-md bg-[var(--ms-brand)] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
                >
                  Đăng bán / Mở lại
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  data-testid="bulk-edit-pause"
                  onClick={() => void runBulkAction('PAUSE')}
                  className="rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2.5 py-1 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-50"
                >
                  Tạm ngưng
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  data-testid="bulk-edit-archive"
                  onClick={() => void runBulkAction('ARCHIVE')}
                  className="rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2.5 py-1 text-[12px] font-medium text-[var(--ms-fg-error)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-50"
                >
                  Lưu trữ
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2 py-1 text-[12px] text-[var(--ms-fg-subtle)] hover:text-[var(--ms-fg-base)]"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>
          )}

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
                    <th className="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Chọn tất cả mặt hàng hiển thị"
                        checked={
                          filtered.length > 0 &&
                          filtered.slice(0, 100).every((r) => selectedIds.includes(r.id))
                        }
                        onChange={toggleSelectAllFiltered}
                      />
                    </th>
                    <th className="px-4 py-2.5">Mặt hàng</th>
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
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${row.name}`}
                            data-testid={`catalog-select-${row.id}`}
                            checked={selectedIds.includes(row.id)}
                            onChange={() => toggleSelect(row.id)}
                          />
                        </td>
                        <td className="px-4 py-3">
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

        {importOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-import-title"
            data-testid="bulk-import-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-3.5">
                <div>
                  <h2
                    id="bulk-import-title"
                    className="text-[15px] font-semibold text-[var(--ms-fg-base)]"
                  >
                    Nhập sản phẩm &amp; dịch vụ hàng loạt (CSV)
                  </h2>
                  <p className="text-[12px] text-[var(--ms-fg-subtle)]">
                    Tối đa 500 dòng / 1 MiB. Kiểm tra thử không ghi dữ liệu trước khi xác nhận.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng cửa sổ nhập CSV"
                  onClick={() => setImportOpen(false)}
                  className="rounded-md p-1.5 text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)]"
                >
                  <XMark className="size-4" />
                </button>
              </div>

              <NotificationSlot className="shrink-0 px-4"/>
              <div className="flex-1 min-h-0 space-y-4 overflow-y-auto px-5 py-4 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] px-3.5 py-2.5">
                  <span className="text-[12px] text-[var(--ms-fg-subtle)]">
                    Định dạng cột: name, type, listing_kind, category_slug, description, location_id, price_vnd, inventory_mode
                  </span>
                  <button
                    type="button"
                    data-testid="bulk-csv-template-btn"
                    onClick={() => void handleDownloadTemplate()}
                    className="rounded border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2.5 py-1 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
                  >
                    Tải file CSV mẫu
                  </button>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--ms-fg-base)]">
                    Chọn tệp .csv hoặc dán nội dung bên dưới
                  </label>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 1_048_576) {
                        setImportError('Tệp CSV vượt quá giới hạn 1 MiB.');
                        return;
                      }
                      void file.text().then((txt) => {
                        setCsvText(txt);
                        setPreviewResult(null);
                        setConfirmResult(null);
                        setImportError(null);
                      });
                    }}
                    className="mb-2 block text-[12px] text-[var(--ms-fg-subtle)]"
                  />
                  <textarea
                    rows={6}
                    data-testid="bulk-csv-textarea"
                    value={csvText}
                    onChange={(e) => {
                      setCsvText(e.target.value);
                      setPreviewResult(null);
                      setConfirmResult(null);
                    }}
                    placeholder="name,type,listing_kind,category_slug,description,location_id,price_vnd,inventory_mode"
                    className="w-full rounded-lg border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] p-2.5 font-mono text-[12px] text-[var(--ms-fg-base)]"
                  />
                </div>

                {importError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] px-3 py-2 text-[12px] text-[var(--ms-fg-error)]"
                  >
                    {importError}
                  </div>
                )}

                {previewResult && (
                  <div data-testid="bulk-csv-preview-summary" className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <MercurBadge tone="neutral">Tổng {previewResult.totalRows} dòng</MercurBadge>
                      <MercurBadge tone="green">Hợp lệ: {previewResult.validRows}</MercurBadge>
                      {previewResult.invalidRows > 0 && (
                        <MercurBadge tone="red">Lỗi: {previewResult.invalidRows}</MercurBadge>
                      )}
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-[var(--ms-border-base)]">
                      <table className="w-full border-collapse text-left text-[12px]">
                        <thead>
                          <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[11px] text-[var(--ms-fg-muted)]">
                            <th className="px-3 py-1.5">Dòng</th>
                            <th className="px-3 py-1.5">Tên mặt hàng</th>
                            <th className="px-3 py-1.5">Kết quả</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--ms-border-base)]">
                          {previewResult.rows.map((r) => (
                            <tr key={r.rowNumber}>
                              <td className="px-3 py-1.5 tabular-nums">{r.rowNumber}</td>
                              <td className="px-3 py-1.5">{r.name || '—'}</td>
                              <td className="px-3 py-1.5">
                                {r.valid ? (
                                  <span className="text-[var(--ms-brand)]">Sẵn sàng tạo</span>
                                ) : (
                                  <span className="text-[var(--ms-fg-error)]">{r.error}</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {confirmResult && (
                  <div
                    data-testid="bulk-csv-confirm-summary"
                    className="rounded-lg border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] px-3.5 py-2.5 text-[12px]"
                  >
                    Đã tạo <strong>{confirmResult.createdCount}</strong> / {confirmResult.totalRows} mặt hàng
                    (lỗi từng dòng: {confirmResult.failedCount}).
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--ms-border-base)] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 py-1.5 text-[12px] font-medium text-[var(--ms-fg-base)]"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={importBusy}
                  data-testid="bulk-csv-preview-btn"
                  onClick={() => void handlePreviewCsv()}
                  className="rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 py-1.5 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-50"
                >
                  Kiểm tra dữ liệu
                </button>
                <button
                  type="button"
                  disabled={importBusy || !previewResult || previewResult.validRows === 0}
                  data-testid="bulk-csv-confirm-btn"
                  onClick={() => void handleConfirmCsv()}
                  className="rounded-md bg-[var(--ms-brand)] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
                >
                  Xác nhận tạo ({previewResult?.validRows ?? 0})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SingleColumnPage>
  );
}
