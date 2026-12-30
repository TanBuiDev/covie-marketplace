'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';

export type Room = {
  id: string;
  merchantId: string;
  name: string;
  subject: string;
  preview?: string;
  unread: number;
  frozen: boolean;
  blocked: boolean;
  blockedByMe: boolean;
};

export function chatPath(merchant?: string) {
  return merchant ? '/seller/messages' : '/messages';
}

export function inboxPath(merchant?: string) {
  return '/chat/rooms' + (merchant ? '?merchantId=' + merchant : '');
}

export function ChatStart({ topic, subjectId, merchant }: {
  topic: 'PRODUCT' | 'STORE' | 'NEED' | 'ORDER';
  subjectId: string;
  merchant?: string;
}) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function start() {
    setBusy(true);
    const res = await clientApi<{ id: string }>(inboxPath(merchant), {
      method: 'POST', body: { topic, subjectId },
    });
    setBusy(false);
    if (res.status === 401) {
      router.push('/login?next=' + encodeURIComponent(location.pathname + location.search));
    } else if (res.ok && res.data) {
      router.push(chatPath(merchant) + '?room=' + res.data.id);
    } else toast.error(res.error || 'Chưa mở được hội thoại.');
  }
  return (
    <button type="button" disabled={busy} onClick={start}
      className="inline-flex min-h-9 items-center justify-center gap-2 rounded-full bg-emerald-50 px-3 text-[13px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">
      <MessageCircle size={16} />{busy ? 'Đang mở…' : merchant ? 'Nhắn khách' : 'Nhắn cửa hàng'}
    </button>
  );
}

export function ChatIndicator({ merchant }: { merchant?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const stream = new EventSource('/api/v1/me/events');
    let seq = 0;
    let previous: number | undefined;
    async function reload() {
      const current = ++seq;
      const res = await clientApi<Room[]>(inboxPath(merchant));
      if (current !== seq || !res.ok || !res.data) return;
      const total = res.data.reduce((sum, room) => sum + room.unread, 0);
      if (previous !== undefined && total > previous) {
        const first = res.data.find(room => room.unread);
        if (first) toast.info('Tin nhắn mới từ ' + first.name, {
          action: { label: 'Mở', onClick: () => location.assign(chatPath(merchant) + '?room=' + first.id) },
        });
      }
      previous = total;
      setCount(total);
    }
    const sync = () => {
      void reload();
      window.dispatchEvent(new Event('chat-update'));
    };
    const inbox=()=>window.dispatchEvent(new Event('covie-inbox'))
    stream.addEventListener('notification.created',inbox)
    stream.addEventListener('chat.message',inbox)
    stream.addEventListener('sync-required',inbox)
    stream.addEventListener('chat.message', sync);
    stream.addEventListener('sync-required', sync);
    window.addEventListener('chat-read', reload);
    const timer = window.setInterval(() => { if (!document.hidden) void reload(); }, 20000);
    void reload();
    return () => {
      seq++;
      stream.close();
      window.removeEventListener('chat-read', reload);
      clearInterval(timer);
    };
  }, [merchant]);
  return (
    <Link href={chatPath(merchant)} aria-label={`Tin nhắn, ${count} chưa đọc`}
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-emerald-100 hover:text-emerald-900">
      <MessageCircle size={20} />
      {count > 0 && <span className="absolute right-0 top-0 rounded-full bg-rose-600 px-1.5 text-xs font-bold text-white">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}
