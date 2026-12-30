'use client';

import { useEffect, useState } from 'react';

import { BellRing } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { catalogProductHref } from '@/lib/catalog-promotion';

type Watch = {
  id: string;
  name: string;
  locationId?: string | null;
  variantId?: string | null;
  price: number;
  previousPrice?: number;
  priceChangedAt?: string;
  inStock: boolean;
  restockedAt?: string;
  unread: boolean;
};
export function ShoppingAlerts() {
  const { user, favoritedItemIds } = useStorefront();
  const owner = user?.id || user?.userId;
  const detail = usePathname() === '/account/favorites';
  const [state, set] = useState<{ owner: string; rows: Watch[] }>();
  const [limit, show] = useState(4);
  const [refresh, reload] = useState(0);
  useEffect(() => {
    if (!owner) return;
    const c = new AbortController();
    async function load() {
      if (document.hidden) return;
      const r = await clientApi<Watch[]>('/me/shopping/watches', { signal: c.signal });
      if (!c.signal.aborted && r.data) set({ owner: owner!, rows: r.data });
    }
    void load();
    const timer = setInterval(load, 30000);
    document.addEventListener('visibilitychange', load);
    return () => {
      clearInterval(timer);
      c.abort();
      document.removeEventListener('visibilitychange', load);
    };
  }, [owner, detail, refresh, favoritedItemIds.size]);
  const rows = owner && state?.owner === owner ? state.rows : [];
  const unread = rows.filter(r => r.unread);
  const changes = rows
    .filter(r => r.priceChangedAt || (r.restockedAt && r.inStock) || !r.inStock)
    .sort((a, b) => Number(b.unread) - Number(a.unread));
  if (!detail && !unread.length) return null;
  if (!detail)
    return (
      <aside className="border-b border-emerald-100 bg-emerald-50">
        <Link
          href="/account/favorites"
          className="mercur-container flex items-center gap-2 py-2 text-sm font-semibold text-emerald-900"
        >
          <BellRing size={16} />
          {unread.length} sản phẩm yêu thích có cập nhật giá hoặc hàng về
        </Link>
      </aside>
    );
  if (!owner || !rows.length) return null;
  return (
    <aside className="mercur-container pt-5">
      <details
        open={unread.length > 0}
        className="rounded-2xl border border-emerald-200 bg-white p-4 text-sm"
      >
        <summary className="cursor-pointer font-semibold text-emerald-900">
          Theo dõi giá và hàng về · {unread.length} cập nhật chưa đọc
        </summary>
        <p className="my-2 text-xs text-stone-600">
          So sánh giá niêm yết thấp nhất giữa các chi nhánh với lần thay đổi gần nhất. Bỏ yêu thích để dừng
          theo dõi.
        </p>
        {!changes.length && <p>Chưa ghi nhận thay đổi.</p>}
        {changes.slice(0, limit).map(r => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 py-3"
          >
            <div>
              <Link
                href={catalogProductHref(r.id, r.locationId, r.variantId)}
                className="font-semibold hover:underline"
              >
                {r.name}
              </Link>
              <div className="flex flex-wrap gap-3">
                {!r.inStock ? (
                  <span className="text-amber-800">Tạm hết hàng</span>
                ) : (
                  r.restockedAt && (
                    <span className="text-emerald-800">
                      Có hàng trở lại · {new Date(r.restockedAt).toLocaleDateString('vi-VN')}
                    </span>
                  )
                )}
                {r.previousPrice != null && r.priceChangedAt && (
                  <span>
                    {r.price < r.previousPrice ? 'Giảm' : 'Tăng'} từ <s>{formatVnd(r.previousPrice)}</s>{' '}
                    {r.price < r.previousPrice ? 'xuống' : 'lên'} {formatVnd(r.price)} ·{' '}
                    {new Date(r.priceChangedAt).toLocaleDateString('vi-VN')}
                  </span>
                )}
              </div>
            </div>
            {r.unread && (
              <Button
                variant="tonal"
                onClick={async () => {
                  const res = await clientApi('/me/shopping/watches/' + r.id + '/read', { method: 'POST' });
                  if (res.ok) reload(i => i + 1);
                  else toast.error('Không đánh dấu được cập nhật');
                }}
              >
                Đánh dấu đã đọc
              </Button>
            )}
          </div>
        ))}
        {limit < changes.length && (
          <Button
            variant="text"
            onClick={() => show(limit + 8)}
          >
            Xem thêm
          </Button>
        )}
      </details>
    </aside>
  );
}
