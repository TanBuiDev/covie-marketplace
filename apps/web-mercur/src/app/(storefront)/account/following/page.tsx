'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, Store, UserMinus, Users } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { clientApi } from '@/lib/covie-api';

interface FollowedMerchantSummary {
  merchantId: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  activeLocationsCount: number;
  followerCount: number;
  followedAt: string;
}

interface PagedFollowsPayload {
  items: FollowedMerchantSummary[];
  page: number;
  size: number;
  totalElements: number;
  hasMore: boolean;
}

export default function BuyerFollowingStoresPage() {
  const { user } = useStorefront();
  const [items, setItems] = useState<FollowedMerchantSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    clientApi<PagedFollowsPayload>(`/me/follows/merchants?page=${page}&size=24`, {
      signal: controller.signal,
    }).then((res) => {
      if (!active) return;
      if (!res.ok || !res.data) {
        setError(res.error || 'Không thể tải danh sách cửa hàng đang theo dõi.');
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

  const handleUnfollow = async (m: FollowedMerchantSummary) => {
    setBusyId(m.merchantId);
    const res = await clientApi(`/me/follows/merchants/${encodeURIComponent(m.merchantId)}`, {
      method: 'DELETE',
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể bỏ theo dõi cửa hàng.');
      return;
    }
    toast.success(`Đã bỏ theo dõi ${m.name}`);
    setItems((prev) => prev.filter((x) => x.merchantId !== m.merchantId));
    setTotal((prev) => Math.max(0, prev - 1));
  };

  return (
    <BuyerAccountShell
      title="Cửa hàng đang theo dõi"
      subtitle="Theo dõi các cửa hàng uy tín gần bạn để mở lại danh mục nhanh khi cần mua sắm."
      actions={
        <Link
          href="/categories"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] hover:bg-[#FAF8F4]"
        >
          <span>Tìm cửa hàng mới</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-4" data-testid="buyer-following-page">
 <Link href="/account/feed" className="block font-semibold text-emerald-800 underline">Xem hàng mới từ các cửa hàng đang theo dõi</Link>
        <div className="flex items-center justify-between rounded-2xl border border-[#DEDAD1] bg-white px-5 py-3.5 text-[13px] text-[#555C54]">
          <span>
            Đang theo dõi <strong className="text-[#252824]">{total}</strong> cửa hàng
          </span>
        </div>

        {loading && (
          <div className="space-y-3">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-[20px] border border-[#DEDAD1] bg-white p-5"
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
            data-testid="following-empty-state"
            className="rounded-[22px] border border-[#DEDAD1] bg-white px-6 py-12 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF8F4] text-[#047857]">
              <Store className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-[18px] font-bold text-[#252824]">
              Bạn chưa theo dõi cửa hàng nào
            </h2>
            <p className="mt-1.5 text-[14px] text-[#555C54]">
              Vào trang cửa hàng đối tác và nhấn Theo dõi để lưu lại tại đây.
            </p>
            <Link
              href="/categories"
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46]"
            >
              <span>Khám phá cửa hàng</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {items.map((m) => (
                <article
                  key={m.merchantId}
                  data-testid="followed-merchant-card"
                  className="flex flex-col justify-between rounded-[20px] border border-[#DEDAD1] bg-white p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/sellers/${m.merchantId}`}
                        className="flex min-w-0 items-center gap-3 group"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#047857] text-white">
                          {m.logoUrl ? (
                            <img
                              src={m.logoUrl}
                              alt={m.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Store className="h-5 w-5" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-[16px] font-bold text-[#252824] group-hover:text-[#047857]">
                            {m.name}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px] text-[#555C54]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
                              {m.activeLocationsCount} chi nhánh
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
                              {m.followerCount} người theo dõi
                            </span>
                          </div>
                        </div>
                      </Link>
                    </div>

                    {m.description && (
                      <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-[#555C54]">
                        {m.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#DEDAD1]/80 pt-3.5">
                    <Link
                      href={`/sellers/${m.merchantId}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#E6F3EB] px-4 text-[12px] font-semibold text-[#047857] hover:bg-[#D4ECDE]"
                    >
                      <span>Xem gian hàng</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    <button
                      type="button"
                      disabled={busyId === m.merchantId}
                      onClick={() => void handleUnfollow(m)}
                      data-testid={`unfollow-merchant-${m.merchantId}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-3.5 text-[12px] font-semibold text-[#555C54] hover:border-[#ECC6BD] hover:bg-[#FCEBE7] hover:text-[#942F28] disabled:opacity-50"
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Bỏ theo dõi</span>
                    </button>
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
