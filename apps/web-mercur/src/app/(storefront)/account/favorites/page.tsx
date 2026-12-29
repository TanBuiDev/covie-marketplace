'use client';

import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Heart, Store, Trash2 } from 'lucide-react';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { catalogProductHref } from '@/lib/catalog-promotion';
import { CATALOG_UNAVAILABLE_IMAGE } from '@/lib/catalog-media-policy';

interface FavoriteItemSummary {
  itemId: string;
  name: string;
  slug: string;
  itemType: 'PRODUCT' | 'SERVICE';
  listingKind: string;
  merchantId: string;
  merchantName: string;
  priceFromVnd: number | null;
  locationId?: string | null;
  variantId?: string | null;
  currencyCode: string;
  primaryImageUrl?: string | null;
  available: boolean;
  favoritedAt: string;
}

interface PagedFavoritesPayload {
  items: FavoriteItemSummary[];
  page: number;
  size: number;
  totalElements: number;
  hasMore: boolean;
}

export default function BuyerFavoritesPage() {
  const { user, removeFavorite } = useStorefront();
  const [items, setItems] = useState<FavoriteItemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    clientApi<PagedFavoritesPayload>(`/me/favorites/items?page=${page}&size=24`, {
      signal: controller.signal,
    }).then((res) => {
      if (!active) return;
      if (!res.ok || !res.data) {
        setError(res.error || 'Không thể tải danh sách yêu thích lúc này.');
      } else {
        setError(null);
        setItems(res.data.items || []);
        setTotal(res.data.totalElements ?? 0);
        setHasMore(Boolean(res.data.hasMore));
      }
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, page, refreshTick]);

  const goPage = useCallback((nextPage: number) => {
    setLoading(true);
    setError(null);
    setPage(nextPage);
  }, []);

  const handleRemove = async (item: FavoriteItemSummary) => {
    setRemovingId(item.itemId);
    const removed = await removeFavorite(item.itemId, item.name);
    setRemovingId(null);
    if (removed) {
      setItems((prev) => prev.filter((x) => x.itemId !== item.itemId));
      setTotal((prev) => Math.max(0, prev - 1));
    }
  };

  return (
    <BuyerAccountShell
      title="Sản phẩm yêu thích"
      subtitle="CoVie tự theo dõi giá và báo khi sản phẩm yêu thích có hàng trở lại."
      actions={
        <Link
          href="/categories"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] hover:bg-[#FAF8F4]"
        >
          <span>Khám phá thêm</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-4" data-testid="buyer-favorites-page">
        <div className="flex items-center justify-between rounded-2xl border border-[#DEDAD1] bg-white px-5 py-3.5 text-[13px] text-[#555C54]">
          <span>
            Tổng cộng <strong className="text-[#252824]">{total}</strong> mục đã lưu
          </span>
        </div>

        {loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-[20px] border border-[#DEDAD1] bg-white p-4"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-2xl border border-[#ECC6BD] bg-[#FCEBE7] p-5 text-[14px] text-[#942F28]"
          >
            <p className="font-semibold">{error}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
              className="mt-3 inline-flex h-9 items-center rounded-full bg-white px-4 text-[13px] font-semibold text-[#942F28]"
            >
              Thử lại
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div
            data-testid="favorites-empty-state"
            className="rounded-[22px] border border-[#DEDAD1] bg-white px-6 py-12 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF8F4] text-[#047857]">
              <Heart className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-[18px] font-bold text-[#252824]">
              Chưa có sản phẩm yêu thích nào
            </h2>
            <p className="mt-1.5 text-[14px] text-[#555C54]">
              Nhấn biểu tượng trái tim trên bất kỳ sản phẩm hoặc dịch vụ nào để lưu vào đây.
            </p>
            <Link
              href="/categories"
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46]"
            >
              <span>Khám phá chợ CoVie</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item, index) => (
                <article
                  key={item.itemId}
                  data-testid="favorite-item-card"
                  className="flex flex-col justify-between overflow-hidden rounded-[20px] border border-[#DEDAD1] bg-white"
                >
                  <Link href={catalogProductHref(item.itemId, item.locationId, item.variantId)} className="block">
                    <div className="covie-catalog-media-frame covie-catalog-media-card relative aspect-[4/3] w-full overflow-hidden">
                      <CatalogMediaImage
                        surface="favorite"
                        contentType={item.itemType}
                        loading={index === 0 ? "eager" : "lazy"}
                        src={item.primaryImageUrl || CATALOG_UNAVAILABLE_IMAGE}
                        alt={item.name}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="px-4 pt-3.5">
                      <h3 className="line-clamp-2 min-h-[44px] text-[15px] leading-[22px] font-semibold text-[#252824] hover:text-[#047857]">
                        {item.name}
                      </h3>
                      <p className="mt-1 flex items-center gap-1.5 text-[12px] text-[#555C54]">
                        <Store className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
                        <span className="truncate">{item.merchantName}</span>
                      </p>
                    </div>
                  </Link>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#DEDAD1]/80 px-4 py-3">
                    <div className="text-[16px] font-bold tabular-nums text-[#252824]">
                      {!item.available ? (item.itemType === 'SERVICE' ? 'Tạm ngưng nhận dịch vụ' : 'Tạm hết hàng') : item.priceFromVnd != null ? formatVnd(item.priceFromVnd) : 'Liên hệ'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={catalogProductHref(item.itemId, item.locationId, item.variantId)}
                        className="inline-flex h-8 items-center rounded-full border border-[#DEDAD1] px-3 text-[12px] font-semibold text-[#252824] hover:bg-[#FAF8F4]"
                      >
                        Xem
                      </Link>
                      <button
                        type="button"
                        disabled={removingId === item.itemId}
                        onClick={() => void handleRemove(item)}
                        aria-label={`Bỏ yêu thích ${item.name}`}
                        data-testid={`remove-favorite-${item.itemId}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#ECC6BD] bg-[#FCEBE7] text-[#942F28] hover:bg-[#F9D7CF] disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {(page > 0 || hasMore) && (
              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => goPage(page - 1)}
                  className="inline-flex h-9 items-center rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] disabled:opacity-40"
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  disabled={!hasMore}
                  onClick={() => goPage(page + 1)}
                  className="inline-flex h-9 items-center rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] disabled:opacity-40"
                >
                  Trang sau
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </BuyerAccountShell>
  );
}
