'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowPath, ChevronRightMini, MagnifyingGlass } from '@medusajs/icons';
import { formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi } from '@/lib/order-status';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
  type MercurBadgeTone,
} from '@/components/seller-core/page-layouts';

interface MoneyLike {
  amount?: number | null;
  currency?: string;
}

interface OrderPricing {
  subtotal?: MoneyLike | number | null;
  shippingFee?: MoneyLike | number | null;
  shippingFeeType?: string | null;
  knownTotal?: MoneyLike | number | null;
  total?: MoneyLike | number | null;
}

interface MerchantOrderRow {
  id: string;
  orderCode?: string;
  status: string;
  type?: string;
  createdAt?: string;
  updatedAt?: string;
  pricing?: OrderPricing | null;
  items?: Array<{ itemName?: string; quantity?: number }>;
}

interface MerchantLocationOption {
  id: string;
  name: string;
}

function amt(v: MoneyLike | number | null | undefined): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v && typeof v === 'object' && typeof v.amount === 'number' && Number.isFinite(v.amount)) {
    return v.amount;
  }
  return null;
}

function statusTone(status: string): MercurBadgeTone {
  if (status === 'COMPLETED' || status === 'DELIVERED') return 'green';
  if (status === 'PENDING_CONFIRMATION') return 'orange';
  if (status.includes('CANCEL') || status === 'REJECTED' || status === 'EXPIRED') return 'red';
  return 'blue';
}

function typeLabelVi(type?: string): string {
  if (type === 'SERVICE') return 'Dịch vụ';
  if (type === 'RESALE') return 'Thanh lý';
  return 'Hàng hóa';
}

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/orders/order-list-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) wired to CoVie MerchantOrderController.
 */
export default function SellerOrdersPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [orders, setOrders] = useState<MerchantOrderRow[]>([]);
  const [locations, setLocations] = useState<MerchantLocationOption[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const initialStatus = searchParams?.get('status') || 'ALL';
  const initialType = searchParams?.get('type') || 'ALL';
  const initialLocationId = searchParams?.get('locationId') || '';
  const initialQ = searchParams?.get('q') || '';

  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [typeFilter, setTypeFilter] = useState(initialType);
  const [locationId, setLocationId] = useState(initialLocationId);
  const [searchQuery, setSearchQuery] = useState(initialQ);

  const syncUrl = useCallback(
    (next: { status?: string; type?: string; locationId?: string; q?: string }) => {
      const params = new URLSearchParams();
      const s = next.status ?? statusFilter;
      const t = next.type ?? typeFilter;
      const l = next.locationId ?? locationId;
      const q = next.q ?? searchQuery;
      if (s && s !== 'ALL') params.set('status', s);
      if (t && t !== 'ALL') params.set('type', t);
      if (l) params.set('locationId', l);
      if (q.trim()) params.set('q', q.trim());
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [statusFilter, typeFilter, locationId, searchQuery, pathname, router]
  );

  // Load merchant locations for location filter
  useEffect(() => {
    const controller = new AbortController();
    sellerApi<MerchantLocationOption[] | { items?: MerchantLocationOption[] }>(
      activeMerchant.id,
      '/locations',
      { signal: controller.signal }
    ).then((res) => {
      if (!res.ok || !res.data) return;
      const list = Array.isArray(res.data) ? res.data : res.data.items || [];
      setLocations(list);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion]);

  // Load real merchant orders with cursor pagination
  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({ limit: '30' });
    if (locationId) qs.set('locationId', locationId);

    sellerApi<{ items?: MerchantOrderRow[]; nextCursor?: string | null; hasMore?: boolean }>(
      activeMerchant.id,
      `/orders?${qs.toString()}`,
      { signal: controller.signal }
    ).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(res.error || `Không thể tải danh sách đơn hàng (HTTP ${res.status})`);
        setOrders([]);
        setLoading(false);
        return;
      }
      setError(null);
      setOrders(res.data?.items || []);
      setNextCursor(res.data?.nextCursor || null);
      setHasMore(Boolean(res.data?.hasMore && res.data?.nextCursor));
      setLoading(false);
    });

    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, locationId, refreshTick]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const qs = new URLSearchParams({ limit: '30', cursor: nextCursor });
    if (locationId) qs.set('locationId', locationId);
    const res = await sellerApi<{
      items?: MerchantOrderRow[];
      nextCursor?: string | null;
      hasMore?: boolean;
    }>(activeMerchant.id, `/orders?${qs.toString()}`);
    if (res.ok && res.data?.items) {
      setOrders((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const merged = [...prev];
        for (const row of res.data?.items || []) {
          if (!seen.has(row.id)) merged.push(row);
        }
        return merged;
      });
      setNextCursor(res.data.nextCursor || null);
      setHasMore(Boolean(res.data.hasMore && res.data.nextCursor));
    }
    setLoadingMore(false);
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && (o.type || 'PRODUCT') !== typeFilter) return false;
      if (q) {
        const hay = `${o.orderCode || ''} ${o.id} ${(o.items || []).map((i) => i.itemName || '').join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, typeFilter, searchQuery]);

  return (
    <SingleColumnPage>
      <div data-testid="seller-orders-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Đơn hàng"
          subtitle={`Quản lý xác nhận, giao nhận và hoàn tất đơn trực tiếp trong phạm vi ${activeMerchant.name} (S07–S16).`}
          badge={<MercurBadge tone="neutral">{filteredOrders.length} đơn đang hiển thị</MercurBadge>}
          actions={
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
          }
        />

        <MercurContainer>
          {/* Toolbar: Search + Status + Type + Location filters */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ms-border-base)] px-4 py-3">
            <div className="relative min-w-[220px] flex-1">
              <MagnifyingGlass className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--ms-fg-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  syncUrl({ q: e.target.value });
                }}
                placeholder="Tìm theo mã đơn hoặc tên sản phẩm..."
                data-testid="seller-orders-search"
                className="h-8 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] pl-8 pr-3 text-[13px] text-[var(--ms-fg-base)] placeholder:text-[var(--ms-fg-muted)]"
              />
            </div>

            <select
              aria-label="Lọc theo trạng thái đơn"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                syncUrl({ status: e.target.value });
              }}
              data-testid="seller-orders-status-filter"
              className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
            >
              <option value="ALL">Mọi trạng thái</option>
              <option value="PENDING_CONFIRMATION">Chờ xác nhận</option>
              <option value="CONFIRMED">Đã xác nhận</option>
              <option value="OUT_FOR_DELIVERY">Đang giao</option>
              <option value="READY_FOR_PICKUP">Chờ khách lấy</option>
              <option value="DELIVERED">Đã giao</option>
              <option value="COMPLETED">Hoàn tất</option>
              <option value="CANCELLED_BEFORE_CONFIRMATION">Hủy trước xác nhận</option>
              <option value="CANCELLED_BY_BUYER">Khách hủy</option>
              <option value="REJECTED">Từ chối</option>
            </select>

            <select
              aria-label="Lọc theo loại đơn"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                syncUrl({ type: e.target.value });
              }}
              className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
            >
              <option value="ALL">Mọi loại đơn</option>
              <option value="PRODUCT">Hàng hóa</option>
              <option value="SERVICE">Dịch vụ</option>
            </select>

            {locations.length > 0 && (
              <select
                aria-label="Lọc theo chi nhánh"
                value={locationId}
                onChange={(e) => {
                  setLoading(true);
                  setLocationId(e.target.value);
                  syncUrl({ locationId: e.target.value });
                }}
                className="h-8 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[12px] text-[var(--ms-fg-base)]"
              >
                <option value="">Tất cả chi nhánh</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {error ? (
            <div className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRefreshTick((t) => t + 1);
                }}
                className="mt-3 rounded-md border border-[var(--ms-border-base)] px-3 py-1.5 text-[12px] text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
              >
                Thử lại
              </button>
            </div>
          ) : loading ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Đang tải danh sách đơn hàng cửa hàng...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Không có đơn hàng nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[11px] font-medium uppercase tracking-wide text-[var(--ms-fg-muted)]">
                      <th className="px-5 py-2.5">Mã đơn</th>
                      <th className="px-4 py-2.5">Loại</th>
                      <th className="px-4 py-2.5">Mặt hàng</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Thời gian</th>
                      <th className="px-4 py-2.5 text-right">Giá trị đơn</th>
                      <th className="px-5 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ms-border-base)]">
                    {filteredOrders.map((o) => {
                      const totalAmt = amt(o.pricing?.total);
                      const knownAmt = amt(o.pricing?.knownTotal);
                      const subAmt = amt(o.pricing?.subtotal);
                      const displayAmt = totalAmt ?? knownAmt ?? subAmt ?? 0;
                      const isNegotiated =
                        o.pricing?.shippingFeeType === 'NEGOTIATED' && totalAmt == null;
                      const firstItem = o.items?.[0]?.itemName;
                      const extraCount = Math.max(0, (o.items?.length || 0) - 1);

                      return (
                        <tr
                          key={o.id}
                          className="transition-colors hover:bg-[var(--ms-bg-base-hover)]"
                        >
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] font-semibold text-[var(--ms-fg-base)]">
                            <Link
                              href={`/seller/orders/${o.id}`}
                              data-testid={`seller-order-link-${o.orderCode || o.id}`}
                              className="hover:text-[var(--ms-fg-interactive)] hover:underline"
                            >
                              #{o.orderCode || o.id.slice(0, 8)}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[12px] text-[var(--ms-fg-subtle)]">
                            {typeLabelVi(o.type)}
                          </td>
                          <td className="max-w-[260px] truncate px-4 py-3 text-[var(--ms-fg-base)]">
                            {firstItem || 'Chi tiết trong đơn'}
                            {extraCount > 0 && (
                              <span className="ml-1 text-[11px] text-[var(--ms-fg-muted)]">
                                (+{extraCount})
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <MercurBadge tone={statusTone(o.status)}>
                              {formatOrderStatusVi(o.status)}
                            </MercurBadge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[12px] text-[var(--ms-fg-subtle)]">
                            {o.createdAt
                              ? new Date(o.createdAt).toLocaleString('vi-VN', {
                                  timeZone: 'Asia/Ho_Chi_Minh',
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })
                              : '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-[var(--ms-fg-base)]">
                            {formatVnd(displayAmt)}
                            {isNegotiated && (
                              <span className="block text-[11px] font-normal text-[var(--ms-fg-muted)]">
                                + Phí giao hàng đang thỏa thuận
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            <Link
                              href={`/seller/orders/${o.id}`}
                              data-testid={`seller-order-open-${o.id}`}
                              className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[var(--ms-fg-interactive)] hover:underline"
                            >
                              <span>Xử lý</span>
                              <ChevronRightMini className="size-4" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {hasMore && (
                <div className="flex justify-center border-t border-[var(--ms-border-base)] px-4 py-3">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void handleLoadMore()}
                    className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-4 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-50"
                  >
                    {loadingMore ? 'Đang tải thêm...' : 'Tải thêm đơn hàng'}
                  </button>
                </div>
              )}
            </>
          )}
        </MercurContainer>
      </div>
    </SingleColumnPage>
  );
}
