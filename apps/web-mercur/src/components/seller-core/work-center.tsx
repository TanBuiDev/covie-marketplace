'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from '@/lib/notifications';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { MercurButton, MercurContainer } from './page-layouts';
import { sellerApi } from './seller-api';

const groups = {
  confirm: 'Chờ xác nhận',
  delivery: 'Giao & nhận hàng',
  service: 'Dịch vụ',
  support: 'Khiếu nại',
  quote: 'Chờ báo giá',
  stock: 'Tồn kho thấp',
};

const actions = {
  CONFIRM: { group: 'confirm', label: 'Xác nhận đơn', endpoint: 'confirm' },
  MARK_READY_FOR_PICKUP: { group: 'delivery', label: 'Sẵn sàng nhận', endpoint: 'mark-ready-for-pickup' },
  MARK_OUT_FOR_DELIVERY: { group: 'delivery', label: 'Bắt đầu giao', endpoint: 'mark-out-for-delivery' },
  MARK_DELIVERED: { group: 'delivery', label: 'Đã giao hàng', endpoint: 'mark-delivered' },
  MARK_SERVICE_PERFORMED: { group: 'service', label: 'Đã thực hiện', endpoint: 'mark-service-performed' },
  RESPOND: { group: 'support', label: 'Trả lời' },
  QUOTE: { group: 'quote', label: 'Báo giá' },
  STOCK_IN: { group: 'stock', label: 'Nhập hàng' },
} as const;

type Group = keyof typeof groups;
type Work = {
  id: string;
  locationId: string;
  location: string;
  title: string;
  detail?: string;
  since?: string;
  action: keyof typeof actions;
  available?: number;
};
type Offer = {
  locationVariantId: string;
  catalogItemName: string;
  variantName: string;
  currentPrice: { amount: number };
  available: boolean;
};

function workKey(item: Work) {
  return [item.id, item.locationId, item.action].join('/');
}

function waitTime(since: string, now: number) {
  const mins = Math.max(0, Math.floor((now - Date.parse(since)) / 60000));
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `Chờ ${mins} phút`;
  const hours = Math.floor(mins / 60);
  return hours < 24 ? `Chờ ${hours} giờ ${mins % 60} phút` : `Chờ ${Math.floor(hours / 24)} ngày ${hours % 24} giờ`;
}

function QuickAction({ item, merchant, close, refresh }: {
  item: Work;
  merchant: string;
  close: () => void;
  refresh: () => void;
}) {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key] = useState(() => crypto.randomUUID());
  const action = actions[item.action];
  const field = 'w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] px-3 py-2 text-sm';

  useEffect(() => {
    if (item.action !== 'QUOTE') return;
    const controller = new AbortController();
    const path = `/need-requests/${item.id}/eligible-items?locationId=${item.locationId}&limit=50`;
    sellerApi<{ items: Offer[] }>(merchant, path, { signal: controller.signal }).then(res => {
      if (controller.signal.aborted) return;
      if (!res.ok) setError(res.error || 'Không tải được danh mục.');
      setOffers(res.data?.items.filter(o => o.available) ?? []);
    });
    return () => controller.abort();
  }, [merchant, item.id, item.locationId, item.action]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const note = String(form.get('note') || '').trim();
    const options = { method: 'POST' as const, headers: { 'Idempotency-Key': key } };
    setBusy(true);
    setError('');
    const send = () => {
      switch (item.action) {
        case 'STOCK_IN':
          return sellerApi(merchant, `/inventory/${item.id}/stock-in`, {
            ...options, body: { quantity: Number(form.get('quantity')), reasonCode: 'SUPPLIER_IN' },
          });
        case 'RESPOND':
          return sellerApi(merchant, `/support-cases/${item.id}/respond`, {
            ...options, body: { body: note },
          });
        case 'QUOTE':
          return clientApi(`/need-requests/${item.id}/responses`, {
            ...options, body: { merchantLocationId: item.locationId, locationVariantIds: [form.get('offer')], note },
          });
        default:
          return clientApi(`/orders/${item.id}/${actions[item.action].endpoint}`, options);
      }
    };
    const result = await send();
    setBusy(false);
    if (result.ok) {
      toast.success(`${item.title} · ${action.label} thành công`);
      close();
    } else {
      setError(result.error || 'Chưa cập nhật được. Vui lòng thử lại.');
    }
    refresh();
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-lg border border-[var(--ms-border-base)] p-3">
      {item.action === 'QUOTE' && (
        <select required name="offer" aria-label="Mặt hàng báo giá" className={field}>
          {!offers?.length && <option value="">{offers ? 'Chưa có mặt hàng phù hợp' : 'Đang tải…'}</option>}
          {offers?.map(o => <option key={o.locationVariantId} value={o.locationVariantId}>
            {o.catalogItemName} · {o.variantName} · {formatVnd(o.currentPrice.amount)}
          </option>)}
        </select>
      )}
      {(item.action === 'QUOTE' || item.action === 'RESPOND') && (
        <>
          <p className="whitespace-pre-wrap break-words text-sm">{item.detail}</p>
          <textarea name="note" className={field} aria-label="Lời nhắn cho khách" placeholder="Lời nhắn cho khách"
            required={item.action === 'RESPOND'} minLength={2} maxLength={2000} />
        </>
      )}
      {item.action === 'STOCK_IN' && (
        <label className="block text-sm">Số lượng nhập thêm
          <input name="quantity" className={field} required type="number" min={1} step={1} />
        </label>
      )}
      {'endpoint' in action && <p className="text-sm">{action.label} cho đơn {item.title}?</p>}
      {error && <div role="alert" className="text-sm text-red-600">{error}</div>}
      <div className="flex justify-end gap-2">
        <MercurButton disabled={busy} onClick={close}>Đóng</MercurButton>
        <MercurButton type="submit" variant="primary" disabled={busy || (item.action === 'QUOTE' && !offers?.length)}>
          {busy ? 'Đang lưu…' : item.action === 'RESPOND' ? 'Gửi phản hồi' : item.action === 'QUOTE' ? 'Gửi báo giá' : action.label}
        </MercurButton>
      </div>
    </form>
  );
}

export function SellerWorkCenter({ merchant, refreshTick }: { merchant: string; refreshTick: number }) {
  const [items, setItems] = useState<Work[] | null>(null);
  const [selected, setSelected] = useState<Group | null>(null);
  const [open, setOpen] = useState('');
  const [limit, setLimit] = useState(5);
  const [now, setNow] = useState(0);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    let pending = false;
    async function load() {
      if (document.hidden || controller.signal.aborted) return;
      if (loading) {
        pending = true;
        return;
      }
      loading = true;
      const res = await sellerApi<Work[]>(merchant, '/work-items', { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (res.ok && res.data) {
        setItems(res.data);
        setNow(Date.now());
        setError('');
      } else {
        setItems(null);
        setError(res.error || 'Chưa tải được công việc.');
      }
      loading = false;
      if (pending) {
        pending = false;
        void load();
      }
    }
    void load();
    const stream = new EventSource('/api/v1/me/events');
    stream.addEventListener('order.updated', load);
    stream.addEventListener('notification.created', load);
    const timer = window.setInterval(load, 15000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      stream.close();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
    };
  }, [merchant, refreshTick, revision]);

  const keys = Object.keys(groups) as Group[];
  const rows = (items || []).filter(item => !selected || actions[item.action].group === selected);
  rows.sort((a, b) => {
    if (a.since && b.since) return Date.parse(a.since) - Date.parse(b.since);
    if (a.since || b.since) return a.since ? -1 : 1;
    return (a.available ?? 0) - (b.available ?? 0);
  });

  return (
    <MercurContainer data-testid="seller-work-center">
      <div className="flex items-center justify-between gap-2 px-4 py-4 sm:px-6">
        <h2 className="text-base font-semibold">Cần xử lý {items && <span className="ml-1 text-[var(--ms-fg-muted)]">{items.length}</span>}</h2>
        {items && <span className="text-xs text-[var(--ms-fg-subtle)]">Cập nhật {new Date(now).toLocaleTimeString('vi-VN')}</span>}
      </div>
      {!items ? <div className="px-5 pb-4 text-sm">{error || 'Đang tải công việc…'}</div> : (
        <>
          <div className="grid grid-cols-2 gap-2 px-4 pb-4 sm:grid-cols-3 sm:px-6 xl:grid-cols-6">
            {keys.map(group => (
              <MercurButton key={group} aria-pressed={group === selected}
                className="h-auto min-h-16 flex-col items-start gap-1 whitespace-normal px-3 py-2 text-left"
                variant={group === selected ? 'primary' : 'secondary'}
                onClick={() => {
                  setSelected(group === selected ? null : group);
                  setOpen('');
                  setLimit(5);
                }}>
                <span className="text-xs">{groups[group]}</span>
                <span className="text-lg font-semibold tabular-nums">{items.filter(item => actions[item.action].group === group).length}</span>
              </MercurButton>
            ))}
          </div>
          {selected && <div className="flex items-center justify-between px-4 pb-2 sm:px-6">
            <strong className="text-sm">{groups[selected]}</strong>
            <MercurButton size="sm" variant="ghost" onClick={() => { setSelected(null); setOpen(''); }}>Xem tất cả</MercurButton>
          </div>}
          {!rows.length && <p className="px-5 pb-5 text-sm">{items.length ? 'Nhóm này đã xử lý xong.' : 'Bạn đã xử lý hết việc đang chờ.'}</p>}
          {rows.slice(0, limit).map(item => {
            const key = workKey(item);
            const action = actions[item.action];
            const detail = item.detail === 'SERVICE' ? 'Dịch vụ' : item.detail === 'PICKUP' ? 'Nhận tại cửa hàng'
              : item.detail === 'SELLER_DELIVERY' ? 'Giao tận nơi' : item.detail;
            return (
              <div key={key} className="border-t border-[var(--ms-border-base)] px-4 py-3 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="break-words text-sm font-semibold">
                      {'endpoint' in action ? <Link className="hover:underline" href={`/seller/orders/${item.id}`}>{item.title}</Link> : item.title}
                    </div>
                    <p className="line-clamp-2 break-words text-xs text-[var(--ms-fg-subtle)]">{item.location} · {detail}</p>
                  </div>
                  {item.since && <time dateTime={item.since} title={new Date(item.since).toLocaleString('vi-VN')} className="text-xs text-[var(--ms-fg-subtle)]">{waitTime(item.since, now)}</time>}
                  {item.available != null && <span className="text-xs font-medium text-amber-700">Còn {item.available}</span>}
                  <MercurButton size="sm" aria-expanded={open === key} onClick={() => setOpen(open === key ? '' : key)}>{action.label}</MercurButton>
                </div>
                {open === key && <QuickAction item={item} merchant={merchant} close={() => setOpen('')} refresh={refresh} />}
              </div>
            );
          })}
          {rows.length > limit && <MercurButton className="w-full" variant="ghost" onClick={() => setLimit(limit + 10)}>Xem thêm ({rows.length - limit})</MercurButton>}
        </>
      )}
    </MercurContainer>
  );
}
