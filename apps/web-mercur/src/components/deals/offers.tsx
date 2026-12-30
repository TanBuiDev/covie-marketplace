'use client';

import { useId, useEffect, useRef, useState } from 'react';

import { ArrowRight, Clock3, Copy, Store, TicketPercent } from 'lucide-react';
import Link from 'next/link';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import { formatVnd } from '@/lib/covie-api';
import { activeOffers, benefit, date, isDealFeed, kinds, matchesOfferSearch, rule, selectPromotedProducts, type Feed, type Kind, type Saving } from '@/lib/deals';
import { fetchPublicRead, malformedRead, type CatalogReadFailure } from '@/lib/catalog-read';
import { CatalogReadRecovery } from '@/components/enterprise/CatalogReadRecovery';
import { EnterpriseProductCard } from '@/components/enterprise/EnterpriseProductCard';

function useFeed(query: string) {
  const [result, set] = useState<{ query: string; data?: Feed; failure?: CatalogReadFailure; receivedAt?: number; pending?: boolean }>();
  const [revision, reload] = useState(0);
  const retryLock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false, dueAt = 0, timer: ReturnType<typeof setTimeout>;
    function schedule() {
      clearTimeout(timer);
      if (controller.signal.aborted || document.hidden) return;
      timer = setTimeout(() => {
        if (Date.now() >= dueAt) void load();
        else schedule();
      }, Math.min(2147483647, Math.max(0, dueAt - Date.now())));
    }
    async function load() {
      if (controller.signal.aborted || inFlight || Date.now() < dueAt) return;
      inFlight = true;
      set(previous => previous?.query === query ? { ...previous, pending: true } : { query, pending: true });
      const read = await fetchPublicRead<Feed>(() => fetch('/api/v1/catalog/deals' + query, {
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: typeof AbortSignal.any === 'function'
          ? AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
          : controller.signal,
      }), true, controller.signal);
      if (controller.signal.aborted) return;
      inFlight = false;
      retryLock.current = false;
      const at = Date.now(), data = read.ok && isDealFeed(read.data) ? read.data : undefined;
      const failure = data ? undefined : read.ok ? malformedRead : read.failure;
      // Never leave a stale sale price visible after a failed refresh.
      set({ query, data, failure, receivedAt: data ? at : undefined, pending: false });
      dueAt = Math.max(at + 60000, failure?.retryAt || 0);
      schedule();
    }
    // Defer initial load one task so development StrictMode mount/cleanup
    // does not issue a second concurrent GET.
    schedule();
    const refreshVisible = () => {
      if (document.hidden) clearTimeout(timer);
      else if (!inFlight && Date.now() >= dueAt) void load();
      else if (!inFlight) schedule();
    };
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [query, revision]);
  const current = result?.query === query ? result : undefined;
  return {
    data: current?.data,
    failure: current?.failure,
    pending: current?.pending || false,
    receivedAt: current?.receivedAt,
    retry: () => {
      if (!retryLock.current && !current?.pending && (!current?.failure?.retryAt || Date.now() >= current.failure.retryAt)) {
        retryLock.current = true;
        reload(n => n + 1);
      }
    }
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
export function CheckoutOffers({location,code,choose,disabled}: {
  location:string;code:string;choose:(s:string)=>void;disabled:boolean;
}){
  const fieldId=useId();
  const [input,setInput]=useState({applied:code,typed:code});
  const typed=input.applied===code?input.typed:code;
  const {data,failure,retry,pending}=useFeed('?locationId='+encodeURIComponent(location));
  if(failure)return <div className="space-y-2"><CatalogReadRecovery compact title="Tạm thời chưa tải được voucher" failure={failure} onRetry={retry} pending={pending}/>{code&&<button type="button" disabled={disabled} onClick={()=>choose('')} className="text-sm font-semibold underline">Bỏ mã {code}</button>}</div>;
  if(!data?.enabled&&!code)return null;
  const manual=(data?.offers??[]).filter(o=>o.deal.kind==='VOUCHER');
  return <section className="mt-4 space-y-3 rounded-2xl border border-dashed border-[var(--covie-border-control)] bg-[var(--covie-bg-subtle)] p-3 text-sm text-[var(--covie-ink-primary)]">
    <label className="block font-semibold" htmlFor={fieldId}>Voucher cửa hàng</label>
    <div className="flex flex-wrap items-center gap-2">
      <input id={fieldId} autoComplete="off" placeholder="Nhập mã ưu đãi" className="min-h-11 min-w-[100px] flex-1 rounded-xl border border-[var(--covie-border-control)] bg-[var(--covie-bg-surface)] px-3 text-base text-[var(--covie-ink-primary)]" maxLength={40} value={typed} disabled={disabled}
        onChange={e=>setInput({applied:code,typed:e.target.value.toUpperCase().trim()})} onKeyDown={e=>{if(e.key==='Enter'&&typed&&typed!==code){e.preventDefault();choose(typed)}}}/>
      <Button type="button" variant="text" disabled={disabled||!typed||typed===code} onClick={()=>choose(typed)}>Áp dụng</Button>
      {code&&<Button type="button" variant="text" disabled={disabled} onClick={()=>{setInput({applied:'',typed:''});choose('')}}>Bỏ mã</Button>}
    </div>
    {manual.length>0&&<details>
      <summary className="cursor-pointer font-semibold">Chọn voucher ({manual.length})</summary>
      {manual.map(({deal:d})=><Button type="button" key={d.id} disabled={disabled} variant="text" className="my-1 block w-full whitespace-normal break-words rounded-xl bg-[var(--covie-bg-surface)] p-3 text-left text-sm text-[var(--covie-accent-primary)]" onClick={()=>choose(d.code)}>{d.code} · {benefit(d)} · Đơn từ {formatVnd(d.minimum)}</Button>)}
    </details>}
    <p className="text-xs leading-5 text-[var(--covie-ink-secondary)]">{code?'Mã đang chọn: '+code+'. Tổng tự cập nhật sau khi kiểm tra điều kiện.':'Để trống để tự chọn mức giảm tốt nhất trong các chương trình tự động. Mỗi đơn áp dụng một ưu đãi.'}</p>
    {(data?.offers?.length??0)>0&&<Link className="block underline" target="_blank" href={'/deals?merchantId='+data!.offers[0].deal.merchantId}>Xem điều kiện của {data!.offers.length} ưu đãi</Link>}
  </section>;
}
export function Offers({ merchant }: { merchant?: string }) {
  const { data, failure, retry, receivedAt, pending } = useFeed(merchant ? '?merchantId=' + encodeURIComponent(merchant) : '');
  const [filter, select] = useState<Kind | 'ALL'>('ALL');
  const [query, search] = useState('');
  const [clock, setClock] = useState(0);
  const initialServerTime = Date.parse(data?.serverNow ?? '');
  // Refresh only at the next actual expiry (plus normal feed polling), not every second.
  useEffect(() => {
    if (!data?.enabled || receivedAt === undefined || !Number.isFinite(initialServerTime)) return;
    const expiryTimes = data.offers.flatMap(({deal, productCards}) => [
      Date.parse(deal.endsAt),
      ...(productCards ?? []).map(({promotion}) => Date.parse(promotion?.endsAt ?? '')),
    ]).filter(Number.isFinite);
    let timer: ReturnType<typeof setTimeout> | undefined;
    function schedule() {
      clearTimeout(timer);
      const now = initialServerTime + Math.max(0, Date.now() - receivedAt!);
      const next = Math.min(...expiryTimes.filter(end => end > now));
      if (Number.isFinite(next)) {
        timer = setTimeout(() => {
          setClock(Date.now());
          schedule();
        }, Math.min(2147483647, next - now + 1));
      }
    }
    function refreshVisible() {
      if (!document.hidden) {
        setClock(Date.now());
        schedule();
      }
    }
    timer = setTimeout(() => {
      setClock(Date.now());
      schedule();
    }, 0);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [data, initialServerTime, receivedAt]);
  const serverTime = Number.isFinite(initialServerTime) && receivedAt !== undefined
    ? initialServerTime + Math.max(0, clock - receivedAt) : undefined;
  const current = activeOffers(data, serverTime);
  const list = current.filter(({ deal: d, products, productCards }) =>
    (filter === 'ALL' || filter === d.kind) &&
    matchesOfferSearch(query, [
      d.code, d.merchantName, d.title, ...Object.values(products),
      ...(productCards ?? []).flatMap(p => [p.name, p.variantName]),
    ])
  );
  const promoted = selectPromotedProducts(current, filter, query, serverTime);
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
          {data?.enabled && (
            <p className="mt-4 inline-flex rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
              Dữ liệu thử nghiệm · Không giao dịch thật
            </p>
          )}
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
      <div className="flex flex-wrap gap-2" role="group" aria-label="Loại ưu đãi">
        {(['ALL', ...Object.keys(kinds)] as (Kind | 'ALL')[]).map(k => (
          <Button
            key={k}
            variant="text"
            className={
              'min-h-10 rounded-full border px-4 text-sm ' +
              (filter === k
                ? 'border-emerald-800 bg-emerald-800 text-white hover:bg-emerald-900 hover:text-white'
                : 'border-stone-300 bg-white text-stone-800')
            }
            aria-pressed={k === filter}
            onClick={() => select(k)}
          >
            {k === 'ALL' ? 'Tất cả' : kinds[k]}
          </Button>
        ))}
      </div>
      {failure ? (
        <CatalogReadRecovery title="Tạm thời chưa tải được ưu đãi" failure={failure} onRetry={retry} pending={pending} />
      ) : !data ? (
        <p role="status">Đang tìm ưu đãi.</p>
      ) : !data.enabled ? (
        <div data-testid="deals-disabled" className="rounded-2xl border border-[#DEDAD1] bg-white p-8 text-center">
          <TicketPercent aria-hidden="true" size={32} className="mx-auto mb-3 text-[#047857]" />
          <h2 className="text-lg font-bold text-[#252824]">Chương trình ưu đãi chưa được mở</h2>
          <p className="mt-2 text-sm leading-6 text-[#555C54]">Bạn vẫn có thể khám phá các sản phẩm đang được đăng bán trên CoVie.</p>
          <Link className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#047857] px-5 text-sm font-semibold text-white hover:bg-[#065F46]" href="/categories">
            Khám phá sản phẩm <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      ) : !list.length && !promoted.length ? (
        <div data-testid="deals-empty" className="rounded-2xl border border-[#DEDAD1] bg-white p-8 text-center">
          <TicketPercent aria-hidden="true" size={32} className="mx-auto mb-3 text-[#047857]" />
          <h2 className="text-lg font-bold text-[#252824]">{current.length ? 'Không tìm thấy ưu đãi phù hợp' : 'Chưa có ưu đãi đang diễn ra'}</h2>
          <p className="mt-2 text-sm leading-6 text-[#555C54]">{current.length ? 'Thử từ khóa khác hoặc chọn tất cả loại ưu đãi.' : 'Các chương trình còn hiệu lực sẽ xuất hiện tại đây.'}</p>
          {current.length ? (
            <Button variant="text" className="mt-3 rounded-full border border-[#DEDAD1]" onClick={() => { select('ALL'); search(''); }}>
              Xóa bộ lọc
            </Button>
          ) : (
            <Link className="mt-3 inline-block font-semibold text-emerald-700 underline" href="/categories">
              Khám phá sản phẩm
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {promoted.length > 0 && (
            <section aria-labelledby="deals-products-heading">
              <h2 id="deals-products-heading" className="text-xl font-bold tracking-tight text-[#252824] sm:text-2xl">Sản phẩm đang giảm giá</h2>
              <p className="mt-2 text-sm leading-6 text-[#555C54]">Mức giá cho phiên bản và cửa hàng được chọn, có hiệu lực theo thời gian của chương trình. Sản phẩm chưa có ảnh riêng được hiển thị với biểu tượng thay thế.</p>
              <div data-testid="deals-product-grid" className={'mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ' + (promoted.length === 3 ? '' : 'xl:grid-cols-4')}>
                {promoted.map((item, index) => (
                  <EnterpriseProductCard
                    key={item.id}
                    item={item}
                    imageLoading={index === 0 ? "eager" : "lazy"}
                    imageSizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  />
                ))}
              </div>
            </section>
          )}
          {list.length > 0 && <section aria-labelledby="deal-conditions-heading">
          <h2 id="deal-conditions-heading" className="mb-4 text-xl font-bold tracking-tight text-[#252824] sm:text-2xl">Chương trình và điều kiện áp dụng</h2>
          <div data-testid="deals-campaign-grid" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
          </section>}
        </div>
      )}
    </main>
  );
}
