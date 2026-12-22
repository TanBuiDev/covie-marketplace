'use client';

import { useEffect, useState } from 'react';

import { ArrowRight, Clock3, Copy, Store, TicketPercent } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { Button } from '@/components/atoms/Button/Button';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { benefit, date, kinds, rule, type Feed, type Kind, type Saving } from '@/lib/deals';

function useFeed(query: string) {
  const [result, set] = useState<{ query: string; data?: Feed; error?: string }>();
  const [revision, reload] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    async function load() {
      const r = await clientApi<Feed>('/catalog/deals' + query, { signal: c.signal });
      if (!c.signal.aborted)
        set(r.ok && r.data ? { query, data: r.data } : { query, error: r.error || 'Không tải được ưu đãi.' });
    }
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 60000);
    return () => {
      c.abort();
      clearInterval(timer);
    };
  }, [query, revision]);
  return {
    data: result?.query === query ? result.data : undefined,
    error: result?.query === query ? result.error : undefined,
    retry: () => reload(n => n + 1)
  };
}
export function Saved({ value }: { value?: Saving }) {
  if (!value) return null;
  return (
    <div className="my-2 space-y-1 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950">
      <strong className="flex items-center gap-2 break-all">
        <TicketPercent
          className="shrink-0"
          size={17}
        />
        {value.code} · {value.title}
      </strong>
      {value.itemDiscount > 0 && <p>Tiền hàng trước giảm {formatVnd(value.originalSubtotal)}</p>}
      <p className="font-bold">
        {value.shippingDiscount ? 'Giảm phí giao hàng' : 'Giảm tiền hàng'} −
        {formatVnd(value.itemDiscount + value.shippingDiscount)}
      </p>
    </div>
  );
}
export function CheckoutOffers({
  location,
  code,
  choose,
  disabled
}: {
  location: string;
  code: string;
  choose: (s: string) => void;
  disabled: boolean;
}) {
  const { data, error, retry } = useFeed('?locationId=' + encodeURIComponent(location));
  if (error)
    return (
      <p role="alert">
        {error}
        <Button
          variant="text"
          onClick={retry}
        >
          Thử lại
        </Button>
      </p>
    );
  if (!data?.enabled) return null;
  const manual = data.offers.filter(o => o.deal.kind === 'VOUCHER');
  return (
    <section className="mt-4 space-y-3 rounded-2xl border border-dashed border-emerald-600/40 bg-emerald-50/50 p-4 text-sm text-emerald-950">
      <label
        className="block font-semibold"
        htmlFor="voucher-code"
      >
        Voucher cửa hàng
      </label>
      <div className="flex gap-1">
        <input
          id="voucher-code"
          autoComplete="off"
          placeholder="Nhập mã ưu đãi"
          className="min-h-11 min-w-0 flex-1 rounded-xl border bg-white px-3 text-base"
          maxLength={40}
          value={code}
          disabled={disabled}
          onChange={e => choose(e.target.value.toUpperCase().trim())}
        />
        {code && (
          <Button
            type="button"
            variant="text"
            disabled={disabled}
            onClick={() => choose('')}
          >
            Bỏ mã
          </Button>
        )}
      </div>
      {manual.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">Chọn voucher ({manual.length})</summary>
          {manual.map(({ deal: d }) => (
            <Button
              type="button"
              key={d.id}
              disabled={disabled}
              variant="text"
              className="my-1 block w-full whitespace-normal break-words rounded-xl bg-white p-3 text-left text-sm text-emerald-900"
              onClick={() => choose(d.code)}
            >
              {d.code} · {benefit(d)} · Đơn từ {formatVnd(d.minimum)}
            </Button>
          ))}
        </details>
      )}
      <p className="text-xs leading-5">
        {code
          ? 'Mã đã chọn thay thế ưu đãi tự động. Tính lại tổng để kiểm tra mức giảm.'
          : 'Để trống để tự chọn mức giảm tốt nhất trong các chương trình tự động. Mỗi đơn áp dụng một ưu đãi.'}
      </p>
      {data.offers.length > 0 && (
        <Link
          className="block underline"
          target="_blank"
          href={'/deals?merchantId=' + data.offers[0].deal.merchantId}
        >
          Xem điều kiện của {data.offers.length} ưu đãi
        </Link>
      )}
    </section>
  );
}
export function Offers({ merchant }: { merchant?: string }) {
  const { data, error, retry } = useFeed(merchant ? '?merchantId=' + encodeURIComponent(merchant) : '');
  const [filter, select] = useState<Kind | 'ALL'>('ALL');
  const [query, search] = useState('');
  const list = (data?.offers || []).filter(
    ({ deal: d, products }) =>
      (filter === 'ALL' || filter === d.kind) &&
      [d.code, d.merchantName, d.title, ...Object.values(products)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  return (
    <main
      id="main-content"
      className="mercur-container space-y-6 py-6"
    >
      <header className="relative overflow-hidden rounded-[28px] bg-[#064c3c] px-6 py-9 text-white sm:p-12">
        <TicketPercent
          aria-hidden
          className="absolute -right-8 -top-5 size-52 -rotate-12 text-[#ffdb8f]/20 sm:right-12 sm:size-64"
        />
        <div className="relative max-w-xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[.18em] text-[#ffda88]">
            {data?.enabled ? 'Ưu đãi từ cửa hàng · Thử nghiệm' : 'Ưu đãi từ cửa hàng'}
          </p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {merchant && data?.offers[0] ? data.offers[0].deal.merchantName : 'Ưu đãi hôm nay'}
          </h1>
          <p className="mt-3 text-sm leading-6 text-emerald-50">
            {data?.enabled
              ? 'Sao chép voucher để nhập khi thanh toán hoặc để CoVie chọn ưu đãi tự động tốt nhất. Mỗi đơn dùng một ưu đãi.'
              : 'Theo dõi các chương trình do cửa hàng tài trợ tại đây.'}
          </p>
          {merchant && (
            <Link
              href="/deals"
              className="mt-3 inline-flex items-center gap-2 text-sm font-semibold underline"
            >
              Tất cả cửa hàng <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </header>
      <input
        type="search"
        aria-label="Tìm ưu đãi"
        className="min-h-12 w-full max-w-lg rounded-full border border-stone-300 bg-white px-5 text-base text-stone-900"
        value={query}
        onChange={e => search(e.target.value)}
        placeholder="Tìm mã, mặt hàng hoặc cửa hàng"
      />
      <div className="flex flex-wrap gap-2">
        {(['ALL', ...Object.keys(kinds)] as (Kind | 'ALL')[]).map(k => (
          <Button
            key={k}
            variant="text"
            className={
              'min-h-10 rounded-full border px-4 text-sm ' +
              (filter === k
                ? 'border-emerald-800 bg-emerald-800 text-white'
                : 'border-stone-300 bg-white text-stone-800')
            }
            aria-pressed={k === filter}
            onClick={() => select(k)}
          >
            {k === 'ALL' ? 'Tất cả' : kinds[k]}
          </Button>
        ))}
      </div>
      {error ? (
        <p role="alert">
          {error}
          <Button onClick={retry}>Thử lại</Button>
        </p>
      ) : !data ? (
        <p>Đang tìm ưu đãi…</p>
      ) : !list.length ? (
        <div className="rounded-2xl border border-dashed p-8 text-center">
          <p>{data.offers.length ? 'Không tìm thấy ưu đãi phù hợp.' : 'Chưa có ưu đãi đang diễn ra.'}</p>
          <Link
            className="mt-3 inline-block font-semibold text-emerald-700 underline"
            href="/nearby"
          >
            Khám phá cửa hàng
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map(({ deal: d, products }) => (
            <article
              key={d.id}
              className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white text-stone-900"
            >
              <div
                className={
                  'space-y-2 p-5 ' +
                  (d.kind === 'VOUCHER' ? 'bg-[#fff0d1] text-[#74370d]' : 'bg-emerald-50 text-emerald-950')
                }
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span>{kinds[d.kind]}</span>
                  <span className="rounded-full bg-white/80 px-3 py-1">
                    {d.kind === 'VOUCHER' ? 'Nhập mã' : 'Tự động'}
                  </span>
                </div>
                <h2 className="text-2xl font-bold">{benefit(d)}</h2>
                <p className="break-words font-semibold">{d.title}</p>
              </div>
              <div className="flex-1 space-y-3 p-5 text-sm">
                <Link
                  className="flex items-center gap-2 font-bold text-emerald-800"
                  href={'/sellers/' + d.merchantId}
                >
                  <Store size={17} />
                  {d.merchantName}
                </Link>
                <p>
                  {d.minimum ? 'Đơn từ ' + formatVnd(d.minimum) + '. ' : ''}
                  {rule(d.kind, d.minQuantity)}
                </p>
                {Object.entries(products).map(([id, name]) => (
                  <Link
                    key={id}
                    className="block underline"
                    href={'/products/' + id}
                  >
                    {name}
                  </Link>
                ))}
                <p className="flex items-center gap-1 text-xs text-stone-600">
                  <Clock3 size={14} />
                  Đến {date(d.endsAt)}
                </p>
              </div>
              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed p-4">
                {d.kind === 'VOUCHER' ? (
                  <>
                    <strong className="break-all font-mono tracking-wider">{d.code}</strong>
                    <Button
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-700 text-sm text-white"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(d.code);
                          toast.success('Đã sao chép mã ' + d.code);
                        } catch {
                          toast.info('Nhập mã ' + d.code + ' khi thanh toán.');
                        }
                      }}
                    >
                      <Copy size={15} />
                      Sao chép
                    </Button>
                  </>
                ) : null}
                <Link
                  href={'/sellers/' + d.merchantId}
                  className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-emerald-800"
                >
                  Ghé cửa hàng <ArrowRight size={16} />
                </Link>
              </footer>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
