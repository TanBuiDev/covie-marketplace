'use client';

import { useEffect, useState } from 'react';

import { Bell } from 'lucide-react';
import Link from 'next/link';

import { clientApi } from '@/lib/covie-api';

export function notifyInbox() {
  window.dispatchEvent(new Event('covie-inbox'));
}
export function useInboxEvents(refresh: () => void) {
  useEffect(() => {
    const reload = () => {
      if (!document.hidden) refresh();
    };
    const timer = window.setInterval(reload, 30000);
    window.addEventListener('covie-inbox', reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener('covie-inbox', reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, [refresh]);
}
export function InboxBell({ seller = false }: { seller?: boolean }) {
  const [total, set] = useState(0);
  useEffect(() => {
    let seq = 0;
    async function load() {
      if (document.hidden) return;
      const current = ++seq;
      const r = await clientApi<{ unreadCount: number }>('/me/notifications?limit=1');
      if (seq === current && r.ok && r.data) set(r.data.unreadCount || 0);
    }
    void load();
    window.addEventListener('covie-inbox', load);
    document.addEventListener('visibilitychange', load);
    const timer = window.setInterval(load, 30000);
    return () => {
      seq++;
      clearInterval(timer);
      window.removeEventListener('covie-inbox', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);
  return (
    <Link
      href={seller ? '/seller/notices' : '/me/notifications'}
      aria-label={'Thông báo, ' + total + ' chưa đọc'}
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-emerald-100 hover:text-emerald-900"
    >
      <Bell size={19} />
      {total > 0 && (
        <span className="absolute right-0 top-0 rounded-full bg-rose-600 px-1.5 text-xs font-bold text-white">
          {total > 99 ? '99+' : total}
        </span>
      )}
    </Link>
  );
}
