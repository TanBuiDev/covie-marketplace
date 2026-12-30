'use client';

import { useEffect, useState, type FormEvent } from 'react';

import Link from 'next/link';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import { formatVnd } from '@/lib/covie-api';
import { benefit, date, kinds, rule, type Deal, type Kind } from '@/lib/deals';

import { sellerApi } from './seller-api';
import { demoFormNow, dealDateIso, demoSaleWindowValid, isDemoSaleDraft, visibleDemoItems } from '@/lib/demo-sale-policy';

type Draft = {
  discountType: string;
  discountValue: number;
  id: string;
  code: string;
  title: string;
  version: number;
  status: string;
  minOrderVnd: number;
  startsAt?: string;
  endsAt?: string;
};
type Item = { id: string; name: string; listingStatus: string };
type Report = {
  dealId: string;
  orders: number;
  completed: number;
  revenue: number;
  saved: number;
  cancelled: number;
};
type Dashboard = { enabled: boolean; deals: Deal[]; reports: Report[]; demoSaleOnly?: boolean; allowedItemIds?: string[] };
const labels: Record<string, string> = {
  ACTIVE: 'Đang chạy',
  ENDED: 'Hết hạn',
  SCHEDULED: 'Đã lên lịch',
  STOPPED: 'Đã dừng'
};
const input = 'block w-full min-w-0 rounded-lg border border-stone-300 bg-white p-2 text-sm text-stone-900';
const local = (value?: string) =>
  value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : '';


export function DealManager({ merchant, drafts, onDemoSaleOnly }: { merchant: string; drafts: Draft[]; onDemoSaleOnly?: (demo: boolean) => void }) {
  const [data, set] = useState<Dashboard>();
  const [items, list] = useState<Item[]>([]);
  const [revision, reload] = useState(0);
  const [draftId, pick] = useState('');
  const [kind, choose] = useState<Kind>('VOUCHER');
  const demo = data?.demoSaleOnly === true;
  const effectiveKind: Kind = demo ? 'SALE' : kind;
  const [now, setNow] = useState(() => demoFormNow());
  const [start, from] = useState('');
  const [end, to] = useState('');
  const [quantity, change] = useState(2);
  const [ids, select] = useState<string[]>([]);
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  const [stopping, confirm] = useState('');
  const selectableDrafts = drafts.filter(d => d.status === 'DRAFT' && (!demo || isDemoSaleDraft(d)));
  const selected = selectableDrafts.find(d => d.id === draftId);
  const scoped = ['SALE', 'BULK', 'COMBO'].includes(effectiveKind);
  const availableItems = demo ? visibleDemoItems(items, data?.allowedItemIds) : items;
  const itemIds = demo ? (ids.length === 1 && availableItems.some(it => it.id === ids[0]) ? ids : []) : ids;
  const validWindow = !demo || demoSaleWindowValid(start, end, now);
  const demoReady = !demo || (!!selected && itemIds.length === 1 && validWindow);
  const refresh = () => reload(v => v + 1);
  useEffect(() => {
    const c = new AbortController();
    Promise.all([
      sellerApi<Dashboard>(merchant, '/deals', { signal: c.signal }),
      sellerApi<Item[]>(merchant, '/catalog-items', { signal: c.signal })
    ]).then(([d, i]) => {
      if (c.signal.aborted) return;
      if (!d.ok || !d.data) return fail(d.error || 'Không tải được chương trình.');
      set(d.data);
      onDemoSaleOnly?.(d.data.demoSaleOnly === true);
      setNow(demoFormNow());
      if (i.ok && i.data) {
        list(i.data.filter(it => it.listingStatus === 'ACTIVE'));
        fail('');
      } else fail('Chưa tải được danh sách mặt hàng.');
    });
    return () => c.abort();
  }, [merchant, revision, onDemoSaleOnly]);
  if (!data) return <div role="status">{error || 'Đang tải khuyến mãi…'} {error && <Button type="button" variant="text" onClick={refresh}>Thử lại</Button>}</div>;
  if (!data.enabled) return <p>Chế độ bản nháp. Chưa bật áp dụng tại thanh toán.</p>;
  const reports = new Map(data.reports.map(r => [r.dealId, r]));
  const totals = data.reports.reduce(
    (a, r) => ({
      orders: a.orders + r.orders,
      completed: a.completed + r.completed,
      revenue: a.revenue + r.revenue,
      saved: a.saved + r.saved
    }),
    { orders: 0, completed: 0, revenue: 0, saved: 0 }
  );
  async function stop(id: string) {
    lock(true);
    const r = await sellerApi(merchant, '/deals/' + id + '/stop', { method: 'POST' });
    lock(false);
    if (!r.ok) return toast.error(r.error || 'Không dừng được chương trình.');
    confirm('');
    refresh();
    toast.success('Đã dừng chương trình.');
  }
  async function launch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || busy) return;
    if (demo && (!isDemoSaleDraft(selected) || itemIds.length !== 1 || !availableItems.some(it => it.id === itemIds[0]) ||
        !demoSaleWindowValid(start, end, demoFormNow()))) {
      setNow(demoFormNow());
      toast.error('Kiểm tra bản nháp DEMO, một sản phẩm được duyệt và thời hạn tối đa 14 ngày.');
      return;
    }
    lock(true);
    const r = await sellerApi(merchant, '/deals', {
      method: 'POST',
      body: {
        draftId: selected.id,
        version: selected.version,
        kind: effectiveKind,
        startsAt: dealDateIso(start),
        endsAt: dealDateIso(end),
        minQuantity: effectiveKind === 'BULK' ? quantity : 1,
        itemIds: scoped ? itemIds : []
      }
    });
    lock(false);
    if (!r.ok) return toast.error(r.error || 'Không thể phát hành chương trình.');
    toast.success('Đã phát hành chương trình.');
    pick('');
    from('');
    to('');
    select([]);
    refresh();
  }
  return (
    <div className="space-y-4 text-sm text-stone-900">
      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">{demo ? "Phát hành SALE · Demo giới hạn" : "Phát hành từ bản nháp · Môi trường thử nghiệm"}</h2>
          <Link
            className="font-semibold text-emerald-800 underline"
            href={'/deals?merchantId=' + merchant}
          >
            Xem ưu đãi của cửa hàng
          </Link>
        </div>
        <p className="text-stone-600">
          Tạo bản nháp ở bên dưới rồi chọn điều kiện và thời hạn. Khi phát hành, chương trình dùng bản sao cố
          định. Xóa bản nháp không dừng chương trình đã phát hành.
        </p>
        {demo && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950" data-testid="demo-sale-policy">
          Chỉ phát hành SALE tự động cho một sản phẩm được máy chủ duyệt còn hàng, giảm 1–30%, đơn tối thiểu 0 ₫, thời hạn tối đa 14 ngày, mã DEMO- và tên bắt đầu bằng DEMO. Cửa hàng tài trợ 100%; không dùng voucher hay cấu hình thanh toán thật.
        </p>}
        {error && <p role="alert">{error}</p>}
        <form
          className="space-y-4"
          onSubmit={launch}
        >
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <label className="min-w-0">
              Bản nháp
              <select
                className={input}
                required
                value={selected?.id || ''}
                onChange={e => {
                  pick(e.target.value);
                  const draft = selectableDrafts.find(d => d.id === e.target.value);
                  from(local(draft?.startsAt));
                  to(local(draft?.endsAt));
                }}
              >
                <option value="">Chọn mã và mức giảm</option>
                {selectableDrafts.map(d => (
                    <option
                      key={d.id}
                      value={d.id}
                    >
                      {d.code} · {d.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Loại ưu đãi
              <select
                className={input}
                value={effectiveKind}
                disabled={demo}
                data-testid="deal-kind-select"
                onChange={e => {
                  choose(e.target.value as Kind);
                  select([]);
                }}
              >
                {Object.entries(kinds).filter(([key]) => !demo || key === "SALE").map(([key, label]) => (
                  <option
                    value={key}
                    key={key}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0">
              Bắt đầu · bỏ trống để chạy ngay
              <input
                className={input}
                type="datetime-local"
                value={start}
                onChange={e => { from(e.target.value); setNow(demoFormNow()); }}
              />
            </label>
            <label className="min-w-0">
              Kết thúc · giờ Việt Nam
              <input
                className={input}
                required
                type="datetime-local"
                value={end}
                onChange={e => { to(e.target.value); setNow(demoFormNow()); }}
              />
            </label>
            {effectiveKind === 'BULK' && (
              <label>
                Số lượng tối thiểu
                <input
                  type="number"
                  min={2}
                  max={9999}
                  required
                  value={quantity || ''}
                  className={input}
                  onChange={e => change(+e.target.value)}
                />
              </label>
            )}
          </div>
          {scoped && (
            <fieldset className="max-h-60 overflow-auto rounded-xl border p-3">
              <legend>Mặt hàng áp dụng · {itemIds.length}/{demo ? 1 : 12}</legend>
              <p className="pb-2 text-xs">
                {demo ? 'Bắt buộc chọn đúng một sản phẩm được máy chủ duyệt.' : effectiveKind === 'COMBO' ? 'Chọn ít nhất hai món.' : 'Không chọn để áp dụng toàn cửa hàng.'}
              </p>
              {demo && availableItems.length === 0 && <p role="status" className="text-xs text-stone-600">Chưa có sản phẩm hợp lệ để phát hành SALE demo.</p>}
              {availableItems.map(it => (
                <label
                  key={it.id}
                  className="flex min-h-9 cursor-pointer gap-2 py-2"
                >
                  <input
                    type={demo ? 'radio' : 'checkbox'}
                    name={demo ? 'demo-sale-item' : undefined}
                    checked={itemIds.includes(it.id)}
                    disabled={!demo && itemIds.length >= 12 && !itemIds.includes(it.id)}
                    onChange={e => select(demo ? [it.id] : e.target.checked ? [...ids, it.id] : ids.filter(v => v !== it.id))}
                  />
                  {it.name}
                </label>
              ))}
            </fieldset>
          )}
          <div className="rounded-xl bg-emerald-50 p-4 text-emerald-950">
            {selected && (
              <p className="mb-1 font-bold">
                {benefit({ ...selected, kind: effectiveKind })} · Đơn từ {formatVnd(selected.minOrderVnd)}
              </p>
            )}
            {rule(effectiveKind, quantity)}{' '}
            {effectiveKind === 'SHIPPING' && 'Ưu đãi này thay mức giảm trên bản nháp bằng toàn bộ phí giao hàng.'}
          </div>
          {demo && !demoReady && <p role="status" className="text-xs text-amber-900" data-testid="demo-sale-blocker">
            {!selected ? 'Tạo hoặc chọn bản nháp hợp lệ theo phạm vi demo.' : itemIds.length !== 1 ? 'Chọn một sản phẩm hợp lệ.' : 'Chọn giờ kết thúc sau giờ bắt đầu và trong giới hạn 14 ngày.'}
          </p>}
          <Button
            data-testid="seller-deal-launch"
            disabled={busy || !selected || !demoReady || (effectiveKind === 'COMBO' && ids.length < 2)}
            type="submit"
            className="rounded-xl bg-emerald-700 text-white disabled:opacity-50"
          >
            Phát hành chương trình
          </Button>
        </form>
      </section>
      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">Hiệu quả chương trình</h2>
          <Button
            variant="text"
            onClick={refresh}
          >
            Làm mới
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            ['Đơn áp dụng', totals.orders],
            ['Hoàn tất', totals.completed],
            ['Doanh thu tiền hàng', formatVnd(totals.revenue)],
            ['Cửa hàng tài trợ', formatVnd(totals.saved)]
          ].map(([k, v]) => (
            <div
              key={k}
              className="rounded-xl bg-stone-50 p-3"
            >
              <p className="text-xs text-stone-600">{k}</p>
              <strong className="mt-1 block break-words text-lg">{v}</strong>
            </div>
          ))}
        </div>
        <p className="text-xs text-stone-600">
          Doanh thu sau giảm, chưa tính phí giao hàng. Doanh thu và chi phí ưu đãi chỉ tính đơn hoàn tất.
        </p>
        {!data.deals.length && <p>Chưa phát hành chương trình nào.</p>}
        {data.deals.map(d => {
          const r = reports.get(d.id);
          return (
            <article
              key={d.id}
              className="space-y-2 border-t py-3"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="break-all">
                  {d.code} · {d.title}
                </strong>
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs">{labels[d.state]}</span>
              </div>
              <p>
                {kinds[d.kind]} · {benefit(d)} · Đơn từ {formatVnd(d.minimum)}
              </p>
              <p className="text-xs">
                {date(d.startsAt)} – {date(d.endsAt)}
              </p>
              <p>
                {r?.orders || 0} đơn · {r?.completed || 0} hoàn tất · {r?.cancelled || 0} hủy, từ chối hoặc
                hết hạn · Doanh thu {formatVnd(r?.revenue || 0)} · Đã giảm {formatVnd(r?.saved || 0)}
              </p>
              {['SCHEDULED', 'ACTIVE'].includes(d.state) &&
                (stopping === d.id ? (
                  <>
                    <Button
                      variant="destructive"
                      disabled={busy}
                      onClick={() => stop(d.id)}
                    >
                      Xác nhận dừng
                    </Button>
                    <Button
                      variant="text"
                      onClick={() => confirm('')}
                    >
                      Quay lại
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="tonal"
                    onClick={() => confirm(d.id)}
                  >
                    Dừng chương trình
                  </Button>
                ))}
            </article>
          );
        })}
      </section>
    </div>
  );
}
