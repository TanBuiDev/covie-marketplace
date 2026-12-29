'use client';

import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import { useEffect, useState } from 'react';

import { History, ShoppingBag } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/atoms/Button/Button';
import { EnterpriseProductCard } from '@/components/enterprise/EnterpriseProductCard';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { clientApi, formatVnd, resolveItemImage, type ShoppingCard } from '@/lib/covie-api';
import { catalogProductHref } from '@/lib/catalog-promotion';

function useHistoryKey() {
  const { user, isAuthLoading } = useStorefront();
  return isAuthLoading ? '' : 'covie.recent.v1.' + (user?.id || user?.userId || 'guest');
}
function historyIds(key: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(ids)
      ? ids.filter(id => typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id)).slice(0, 24)
      : [];
  } catch {
    return [];
  }
}
export function RememberView({ id }: { id: string }) {
  const key = useHistoryKey();
  useEffect(() => {
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify([id, ...historyIds(key).filter(i => i !== id)].slice(0, 24)));
    } catch {
      /* Private browsing may disable storage. */
    }
  }, [key, id]);
  return null;
}
export function ShoppingResume() {
  const key = useHistoryKey();
  const { totalCartItems, user } = useStorefront();
  const [result, setResult] = useState<{ key: string; cards: ShoppingCard[] }>();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!key) return;
    const ids = historyIds(key);
    if (!ids.length) return;
    const c = new AbortController();
    clientApi<ShoppingCard[]>('/catalog/recent-items?ids=' + ids.join(','), { signal: c.signal }).then(r => {
      if (!c.signal.aborted && r.data)
        setResult({ key, cards: r.data.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) });
    });
    return () => c.abort();
  }, [key]);
  const cards = result?.key === key ? result.cards : [];
  if (!cards.length && !totalCartItems && !user) return null;
  return (
    <section className="mercur-container pt-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="covie-type-section">Tiếp tục mua sắm</h2>
        <div className="flex flex-wrap items-center gap-4 text-sm font-semibold text-emerald-800">
          {!!user && <Link href="/account/feed">Mới từ cửa hàng theo dõi</Link>}
          {totalCartItems > 0 && (
            <Link
              href="/cart"
              className="inline-flex items-center gap-2"
            >
              <ShoppingBag size={17} />
              Giỏ hàng ({totalCartItems})
            </Link>
          )}
        </div>
      </div>
      {cards.length > 0 && (
        <>
          <div className="mb-3 mt-5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <h3 className="flex items-center gap-2">
              <History size={16} />
              Vừa xem trên thiết bị này
            </h3>
            <div>
              {cards.length > 4 && (
                <Button
                  variant="text"
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? 'Thu gọn' : 'Xem tất cả (' + cards.length + ')'}
                </Button>
              )}
              <Button
                variant="text"
                onClick={() => {
                  try {
                    localStorage.removeItem(key);
                  } finally {
                    setResult(undefined);
                  }
                }}
              >
                Xóa lịch sử
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.slice(0, expanded ? 24 : 4).map(c => (
              <Link
                key={c.id}
                href={catalogProductHref(c.id, c.locationId, c.variantId)}
                className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#dedad1] bg-white p-3 hover:border-emerald-600"
              >
                <CatalogMediaImage
                  alt=""
                  src={resolveItemImage(c)}
                  surface="thumbnail"
                  sizes="64px"
                  className="size-16 shrink-0 rounded-xl"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs text-stone-600">{c.merchant.name}</p>
                  <p className="truncate text-sm font-semibold">{c.name}</p>
                  <p className="text-sm font-bold text-emerald-800">
                    {c.inStock ? formatVnd(c.priceFrom?.amount) : c.type === 'SERVICE' ? 'Tạm ngưng nhận dịch vụ' : 'Tạm hết hàng'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
export function FollowedFeed() {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ page: number; rows?: ShoppingCard[] }>();
  useEffect(() => {
    const c = new AbortController();
    clientApi<ShoppingCard[]>('/me/shopping/feed?page=' + page, { signal: c.signal }).then(r => {
      if (!c.signal.aborted) setData({ page, rows: r.data || undefined });
    });
    return () => c.abort();
  }, [page]);
  if (data?.page !== page) return <p role="status">Đang tải sản phẩm…</p>;
  if (!data.rows) return <p role="alert">Không tải được sản phẩm. Vui lòng tải lại trang.</p>;
  if (!data.rows.length && !page)
    return (
      <p>
        Chưa có sản phẩm mới.{' '}
        <Link
          className="underline"
          href="/account/following"
        >
          Xem cửa hàng đang theo dõi
        </Link>
      </p>
    );
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {data.rows.slice(0, 12).map(c => (
          <div key={c.id}>
            <p className="mb-2 text-xs font-semibold text-emerald-800">
              {new Date(c.createdAt).toLocaleDateString('vi-VN')}
              {!c.inStock ? (c.type === 'SERVICE' ? ' · Tạm ngưng nhận dịch vụ' : ' · Tạm hết hàng') : ''}
            </p>
            <EnterpriseProductCard item={c} />
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-center gap-3">
        {page > 0 && (
          <Button
            variant="tonal"
            onClick={() => setPage(page - 1)}
          >
            Trang trước
          </Button>
        )}
        {data.rows.length > 12 && (
          <Button
            variant="tonal"
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </Button>
        )}
      </div>
    </>
  );
}
