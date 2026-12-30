'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ImagePlus, Package, Send, Truck, CalendarClock, Flag, Ban } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { chatPath, inboxPath, type Room } from './chat-links';

type Kind = 'TEXT' | 'PRODUCT' | 'IMAGE' | 'TIME' | 'FEE' | 'ACCEPT' | 'DECLINE';
export type Message = {
  seq: number;
  seller: boolean;
  kind: Kind;
  content: string;
  productId?: string;
  proposal?: number;
  createdAt: string;
};
type Product = { id: string; name: string };
const input = 'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900';
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-stone-100 disabled:opacity-50';
const primary = 'inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50';

async function prepareImage(file: File) {
  if (file.size > 12 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw Error('Chọn ảnh JPEG, PNG hoặc WebP tối đa 12 MB.');
  }
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.72).split(',')[1];
}

function describe(kind: Kind, value: string) {
  if (kind === 'FEE') return 'Phí giao hàng · ' + formatVnd(Number(value));
  if (kind === 'TIME') return 'Lịch dịch vụ · ' + new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) + ' (giờ Việt Nam)';
  return value;
}

export function History({ messages, id, seller, decide, report, busy }: {
  messages: Message[];
  id: string;
  seller?: boolean;
  report?: string;
  busy?: boolean;
  decide?: (kind: Kind, proposal: number) => void;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages.length]);
  const answers = new Map(messages.filter(m => m.proposal).map(m => [m.proposal, m.content]));
  const latest = new Map(messages.map(m => [m.kind, m.seq]));
  return (
    <div ref={scroll} aria-label="Lịch sử tin nhắn" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#faf9f6] p-4">
      {!messages.length && <p className="m-auto text-center text-sm text-stone-500">Gửi lời nhắn đầu tiên để bắt đầu trao đổi.</p>}
      {messages.map(m => {
        const mine = m.seller === seller;
        const proposal = m.kind === 'FEE' || m.kind === 'TIME';
        const outcome = answers.get(m.seq);
        const canReply = proposal && !mine && !outcome && decide && latest.get(m.kind) === m.seq;
        return (
          <div key={m.seq} className={`max-w-[86%] ${mine ? 'self-end' : 'self-start'}`}>
            <div className={`rounded-2xl px-3.5 py-2 text-sm shadow-sm ${mine ? 'rounded-br-sm bg-emerald-700 text-white' : 'rounded-bl-sm bg-white text-stone-900'}`}>
              {m.kind === 'IMAGE' ? (
                <a target="_blank" rel="noreferrer" href={`/api/v1/chat/rooms/${id}/images/${m.seq}${report ? '?reportId=' + report : ''}`}>
                  <img alt="Ảnh trong hội thoại" className="max-h-60 rounded-lg" src={`/api/v1/chat/rooms/${id}/images/${m.seq}${report ? '?reportId=' + report : ''}`} />
                </a>
              ) : m.kind === 'PRODUCT' ? (
                <Link href={`/products/${m.productId}`} className="inline-flex items-center gap-2 underline"><Package size={18} />{m.content}</Link>
              ) : (
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{describe(m.kind, m.content)}</p>
              )}
              {proposal && <p className="mt-1 text-xs">{outcome || (latest.get(m.kind) === m.seq ? 'Đề xuất đang chờ' : 'Đã có đề xuất mới')}</p>}
              {canReply && <div className="mt-2 flex flex-wrap gap-1">
                <button className={primary} disabled={busy} onClick={() => decide('ACCEPT', m.seq)}>Đồng ý</button>
                <button className={button} disabled={busy} onClick={() => decide('DECLINE', m.seq)}>Từ chối</button>
              </div>}
            </div>
            <p className="mt-1 text-[11px] text-stone-500">{m.seller ? 'Cửa hàng' : 'Người mua'} · {new Date(m.createdAt).toLocaleString('vi-VN')}</p>
          </div>
        );
      })}
    </div>
  );
}

function Thread({ room, seller, reload }: { room: Room; seller: boolean; reload: () => void }) {
  const base = '/chat/rooms/' + room.id;
  const [messages, setMessages] = useState<Message[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [mode, setMode] = useState<Kind | 'REPORT'>('TEXT');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const blocked = room.frozen || room.blocked;
  const retry = useRef({ payload: '', id: '' });

  useEffect(() => {
    let active = true;
    let seq = 0;
    async function load() {
      if (document.hidden) return;
      const request = ++seq;
      const res = await clientApi<Message[]>(base + '/messages');
      if (!active || request !== seq) return;
      if (!res.ok || !res.data) {
        setMessages([]);
        setError(res.error || 'Không tải được hội thoại.');
        return;
      }
      setMessages(res.data);
      setError('');
      const last = res.data.at(-1);
      if (last && room.unread && !document.hidden) {
        const seen = await clientApi(base + '/read', { method: 'POST', body: { seq: last.seq } });
        if (active && seen.ok) {
          window.dispatchEvent(new Event('chat-read'));
          reload();
        }
      }
    }
    void load();
    window.addEventListener('chat-update', load);
    document.addEventListener('visibilitychange', load);
    const timer = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('chat-update', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [base, revision, room.unread, reload]);

  async function send(kind: Kind, value = '', proposal?: number) {
    const payload = { kind, content: value, productId: kind === 'PRODUCT' ? value : undefined, proposal };
    const serialized = JSON.stringify(payload);
    if (retry.current.payload !== serialized) retry.current = { payload: serialized, id: crypto.randomUUID() };
    const res = await clientApi(base + '/messages', {
      method: 'POST', body: { ...payload, requestId: retry.current.id },
    });
    if (res.ok) {
      retry.current.payload = '';
      if (kind === 'TEXT') setDraft('');
      setMode('TEXT');
    } else toast.error(res.error || 'Chưa gửi được tin.');
    setRevision(v => v + 1);
    reload();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const value = String(form.get('value') || '').trim();
    setBusy(true);
    try {
      if (mode === 'REPORT') {
        const res = await clientApi(base + '/reports', { method: 'POST', body: { reason: value } });
        if (res.ok) {
          toast.success('Đã gửi báo cáo tới bộ phận kiểm duyệt.');
          setMode('TEXT');
        } else toast.error(res.error || 'Không thể gửi báo cáo.');
      } else if (mode === 'IMAGE') {
        await send(mode, await prepareImage(form.get('value') as File));
      } else if (mode === 'TIME') {
        await send(mode, new Date(value + ':00+07:00').toISOString());
      } else await send(mode, value);
    } catch {
      toast.error('Kiểm tra lại ảnh hoặc nội dung bạn đã chọn.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleBlock() {
    setBusy(true);
    const res = await clientApi(base + '/block?blocked=' + !room.blockedByMe, { method: 'PUT' });
    if (!res.ok) toast.error(res.error || 'Không cập nhật được trạng thái chặn.');
    reload();
    setBusy(false);
  }

  const tools = [
    ['IMAGE', 'Ảnh', ImagePlus], ['PRODUCT', 'Sản phẩm', Package],
    ['FEE', 'Phí giao', Truck], ['TIME', 'Hẹn giờ', CalendarClock],
  ] as const;
  return (
    <>
      <div className="flex items-center gap-2 border-b border-stone-200 p-3">
        <Link aria-label="Danh sách tin nhắn" href={chatPath(seller ? room.merchantId : undefined)} className="md:hidden"><ArrowLeft size={20} /></Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{room.name}</h2>
          <p className="truncate text-xs text-stone-500">{room.subject}</p>
        </div>
        <button className={button} disabled={busy || room.frozen} onClick={toggleBlock}><Ban size={16} />{room.blockedByMe ? 'Bỏ chặn' : 'Chặn'}</button>
        <button className={button} aria-label="Báo cáo hội thoại" title="Báo cáo hội thoại" disabled={busy} onClick={() => setMode('REPORT')}><Flag size={16} /></button>
      </div>
      {error && <p role="alert">{error}</p>}
      <History id={room.id} messages={messages} seller={seller} busy={busy}
        decide={blocked ? undefined : async (kind, seq) => {
          setBusy(true);
          try { await send(kind, '', seq); } finally { setBusy(false); }
        }} />
      {blocked && mode !== 'REPORT' ? (
        <p className="p-4 text-center text-sm">{room.frozen ? 'Hội thoại đã bị khóa bởi kiểm duyệt viên.' : 'Hội thoại đang bị chặn.'}</p>
      ) : (
        <form onSubmit={submit} className="border-t border-stone-200 p-3">
          <div className="mb-2 flex flex-wrap items-center gap-1">
            {mode === 'TEXT' ? tools.map(([kind, label, Icon]) => (
              <button key={kind} type="button" disabled={busy} className={button + ' !px-2 !text-xs'} onClick={async () => {
                setMode(kind);
                if (kind === 'PRODUCT') {
                  const res = await clientApi<Product[]>(base + '/products');
                  setProducts(res.data || []);
                }
              }}><Icon size={16} />{label}</button>
            )) : <>
              <span className="min-w-0 flex-1 text-xs font-medium">{{
                REPORT: 'Lý do báo cáo · Kiểm duyệt viên sẽ xem lịch sử đến thời điểm này',
                TIME: 'Đề xuất lịch dịch vụ (giờ Việt Nam)', FEE: 'Đề xuất phí giao hàng (₫)',
                IMAGE: 'Ảnh JPEG, PNG hoặc WebP', PRODUCT: 'Chọn sản phẩm của cửa hàng',
                ACCEPT: '', DECLINE: '',
              }[mode]}</span>
              <button type="button" disabled={busy} className={button} onClick={() => setMode('TEXT')}>Hủy</button>
            </>}
          </div>
          <div className="flex items-center gap-2" key={mode}>
            {mode === 'PRODUCT' ? (
              <select name="value" className={input} required aria-label="Chọn sản phẩm">
                <option value="">Chọn sản phẩm</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            ) : mode === 'TEXT' ? (
              <input name="value" className={input} value={draft} disabled={busy} onChange={e => setDraft(e.target.value)}
                placeholder="Nhập tin nhắn…" required maxLength={2000} aria-label="Tin nhắn" />
            ) : (
              <input name="value" className={input} required aria-label="Nội dung" maxLength={2000}
                type={mode === 'TIME' ? 'datetime-local' : mode === 'FEE' ? 'number' : mode === 'IMAGE' ? 'file' : 'text'}
                accept="image/jpeg,image/png,image/webp" min={0} max={999999999} />
            )}
            <button className={primary} disabled={busy} aria-label="Gửi" type="submit"><Send size={16} /></button>
          </div>
        </form>
      )}
    </>
  );
}

export function Messages({ merchant, selected }: { merchant?: string; selected?: string }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(v => v + 1), []);
  useEffect(() => {
    let active = true;
    async function load() {
      const res = await clientApi<Room[]>(inboxPath(merchant));
      if (!active) return;
      setRooms(res.ok && res.data ? res.data : []);
      setError(res.ok ? '' : res.error || 'Không tải được hộp thư.');
    }
    void load();
    const sync = () => { if (!document.hidden) void load(); };
    window.addEventListener('chat-update', sync);
    const timer = setInterval(sync, 10000);
    return () => {
      active = false;
      window.removeEventListener('chat-update', sync);
      clearInterval(timer);
    };
  }, [merchant, revision]);
  const current = rooms.find(r => r.id === selected);
  return (
    <div className="flex h-[min(72dvh,760px)] min-h-[420px] w-full min-w-0 overflow-hidden rounded-2xl border border-stone-200 bg-white text-stone-900">
      <aside className={`${selected ? 'hidden md:block' : ''} w-full overflow-y-auto border-r border-stone-200 md:w-[32%]`}>
        <h1 className="p-4 text-xl font-bold">Tin nhắn</h1>
        {!rooms.length && <p className="p-4 text-sm">{error || 'Chưa có cuộc trò chuyện.'}</p>}
        {rooms.map(r => <Link key={r.id} href={chatPath(merchant) + '?room=' + r.id}
          className={`block border-t border-stone-100 p-4 hover:bg-stone-50 ${r.id === selected ? 'bg-emerald-50' : ''}`}>
          <div className="flex items-center justify-between gap-1">
            <strong className="truncate text-sm">{r.name}</strong>
            {r.unread > 0 && <span className="rounded-full bg-emerald-700 px-2 text-xs text-white">{r.unread}</span>}
          </div>
          <p className="truncate text-xs text-emerald-800">{r.subject}</p>
          <p className="mt-1 truncate text-sm text-stone-500">{r.preview || 'Chưa có tin nhắn'}</p>
        </Link>)}
      </aside>
      <section className={`${selected ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
        {current ? <Thread key={current.id} room={current} seller={!!merchant} reload={reload} /> :
          <Link className="m-auto p-4 text-sm" href={chatPath(merchant)}>{error || 'Chọn hội thoại để xem tin nhắn'}</Link>}
      </section>
    </div>
  );
}
