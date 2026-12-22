'use client';

import { useState } from 'react';

import { Check, RotateCcw } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/atoms/Button/Button';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { clientApi, formatVnd, type CovieItemDetail } from '@/lib/covie-api';
import { formatOrderStatusVi, isTerminalOrderStatus } from '@/lib/order-status';

type Line = {
  catalogItemId?: string;
  variantId?: string;
  locationVariantId?: string;
  quantity: number;
  snapshot?: { name?: string; variantName?: string };
};
type Summary = {
  status: string;
  type?: string;
  items?: Line[];
  merchant?: { locationId?: string };
  fulfillment?: { productMethod?: string };
};
export function Progress({ order: o }: { order: Summary }) {
  const pickup = o.fulfillment?.productMethod === 'PICKUP';
  const service = o.type === 'SERVICE';
  const steps = [
    'Đã đặt',
    'Xác nhận',
    ...(service ? [] : [pickup ? 'Sẵn sàng lấy' : 'Đang giao']),
    service ? 'Đã thực hiện' : pickup ? 'Chờ xác nhận nhận hàng' : 'Đã giao',
    'Hoàn tất'
  ];
  const current = (
    {
      PENDING_CONFIRMATION: 0,
      CONFIRMED: 1,
      OUT_FOR_DELIVERY: 2,
      READY_FOR_PICKUP: 2,
      AWAITING_BUYER_CONFIRMATION: steps.length - 2,
      COMPLETED: steps.length - 1
    } as Record<string, number>
  )[o.status];
  return (
    <section
      aria-label="Tiến trình đơn hàng"
      className="mt-6 rounded-2xl border border-[#dedad1] bg-white p-5"
    >
      {current == null ? (
        <div className="flex items-center gap-3 text-sm">
          <span>Đã đặt</span>
          <span className="h-px flex-1 bg-stone-300" />
          <strong className="text-amber-800">{formatOrderStatusVi(o.status)}</strong>
        </div>
      ) : (
        <ol className="flex flex-col gap-y-3 sm:flex-row">
          {steps.map((step, i) => (
            <li
              key={step}
              aria-current={i === current ? 'step' : undefined}
              className={
                'relative flex flex-1 items-center gap-3 text-sm sm:flex-col sm:text-center ' +
                (i <= current ? 'font-semibold text-emerald-800' : 'text-stone-500')
              }
            >
              {i > 0 && (
                <span
                  className={
                    'absolute bottom-1/2 left-4 h-full w-0.5 -translate-x-1/2 sm:bottom-auto sm:left-0 sm:top-4 sm:h-0.5 sm:w-full ' +
                    (i <= current ? 'bg-emerald-600' : 'bg-stone-200')
                  }
                />
              )}
              <span
                className={
                  'relative grid size-8 place-items-center rounded-full border ' +
                  (i <= current
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-stone-300 bg-white') +
                  (i === current ? ' ring-4 ring-emerald-100' : '')
                }
              >
                {i < current || o.status === 'COMPLETED' ? <Check size={16} /> : i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
export function RepeatOrder({ order }: { order: Summary }) {
  const { addToCart, isMutatingCart } = useStorefront();
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ line: Line; price?: number; done?: boolean }[]>();
  if (!isTerminalOrderStatus(order.status) || !order.items?.length) return null;
  if (order.type === 'SERVICE')
    return (
      <div className="mt-3 flex flex-wrap gap-3">
        {order.items.map(
          (l, i) =>
            l.catalogItemId && (
              <Link
                key={i}
                href={'/products/' + l.catalogItemId + '?variant=' + (l.variantId || '')}
                className="font-semibold text-emerald-800 underline"
              >
                Đặt lại dịch vụ và chọn lịch
              </Link>
            )
        )}
      </div>
    );
  async function inspect() {
    setBusy(true);
    const result = [];
    for (const line of order.items || []) {
      const url = '/catalog/items/' + line.catalogItemId + '?locationId=' + order.merchant?.locationId;
      const item =
        line.catalogItemId && order.merchant?.locationId
          ? (await clientApi<CovieItemDetail>(url)).data
          : null;
      const offer = item?.variants.find(
        v => v.id === line.variantId && v.offer?.locationVariantId === line.locationVariantId
      )?.offer;
      result.push({ line, price: offer?.available ? offer.price.amount : undefined });
    }
    setLines(result);
    setBusy(false);
  }
  async function add() {
    if (!lines || busy) return;
    setBusy(true);
    for (const row of lines) {
      if (row.done || row.price == null || !row.line.locationVariantId) continue;
      const ok = await addToCart(row.line.locationVariantId, row.line.quantity, row.line.snapshot?.name);
      if (ok) setLines(prev => prev?.map(r => (r === row ? { ...r, done: true } : r)));
    }
    setBusy(false);
  }
  return (
    <div className="mt-4 border-t border-stone-200 pt-4 text-sm">
      {!lines ? (
        <Button
          disabled={busy}
          onClick={inspect}
          className="inline-flex items-center gap-2 rounded-full bg-emerald-700 text-white"
        >
          <RotateCcw size={16} />
          {busy ? 'Đang kiểm tra giá…' : 'Mua lại'}
        </Button>
      ) : (
        <>
          <h3 className="font-semibold">Mua lại tại chi nhánh cũ</h3>
          <p className="my-2 text-stone-600">
            Giá hiện tại chưa gồm phí giao hàng. Tồn kho được kiểm tra khi thanh toán.
          </p>
          {lines.map(({ line, price, done }, i) => (
            <div
              key={i}
              className="flex flex-wrap justify-between gap-2 py-2"
            >
              <span>
                {line.snapshot?.name || 'Sản phẩm'} × {line.quantity}
              </span>
              {done ? (
                <span>Đã thêm</span>
              ) : price != null ? (
                <strong>{formatVnd(price * line.quantity)}</strong>
              ) : line.catalogItemId ? (
                <Link
                  className="underline"
                  href={'/products/' + line.catalogItemId}
                >
                  Không khả dụng · Chọn lại
                </Link>
              ) : (
                <span>Không còn bán</span>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-4">
            {lines.some(r => r.price != null && !r.done) && (
              <Button
                className="rounded-full bg-emerald-700 text-white"
                disabled={busy || isMutatingCart}
                onClick={add}
              >
                Thêm món còn bán vào giỏ
              </Button>
            )}
            {lines.some(r => r.done) && (
              <Link
                href="/cart"
                className="font-semibold text-emerald-800"
              >
                Xem giỏ hàng
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}
