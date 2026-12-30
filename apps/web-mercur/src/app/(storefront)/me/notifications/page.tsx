'use client';

import React, { useCallback, useEffect, useState } from 'react';

import { Bell, CheckCheck } from 'lucide-react';
import Link from 'next/link';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { notifyInbox, useInboxEvents } from '@/components/pwa/inbox';
import { PushPanel } from '@/components/pwa/push-panel';
import { clientApi } from '@/lib/covie-api';
import { display, type Notice as NotificationItem } from '@/lib/notices';

export default function BuyerNotificationsPage() {
  const { user } = useStorefront();
  return <PersonalInbox key={user?.id || user?.userId || 'guest'} />;
}
function PersonalInbox() {
  const { user } = useStorefront();
  const focus = React.useRef(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const itemsRef = React.useRef(0);
  const [cursor, next] = useState<string>();
  const [total, count] = useState(0);
  const [error, fail] = useState('');
  const [busy, lock] = useState(false);
  const refresh = useCallback(() => setRefreshTick(t => t + 1), []);
  useInboxEvents(refresh);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    clientApi<{ items: NotificationItem[]; nextCursor?: string; unreadCount: number }>(
      '/me/notifications?limit=40',
      {
        signal: controller.signal
      }
    ).then(res => {
      if (!active) return;
      if (res.ok && res.data) {
        const rows = res.data.items.map(display);
        setItems(prev => {
          const ids = new Set(rows.map(n => n.id));
          return prev.length > 40 ? [...rows, ...prev.filter(n => !ids.has(n.id))] : rows;
        });
        next(old => (itemsRef.current > 40 ? old : res.data?.nextCursor));
        count(res.data.unreadCount);
        fail('');
      } else fail(res.error || 'Không tải được thông báo.');
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, refreshTick]);

  useEffect(() => {
    if (loading || focus.current) return;
    const notice = new URLSearchParams(window.location.search).get('notice');
    if (!notice) return;
    const el = document.getElementById('notice-' + notice);
    if (el) {
      focus.current = true;
      el.focus();
      el.scrollIntoView({ block: 'center' });
    }
  }, [loading, items]);
  async function more() {
    if (!cursor || busy) return;
    lock(true);
    const r = await clientApi<{ items: NotificationItem[]; nextCursor?: string }>(
      '/me/notifications?limit=40&cursor=' + encodeURIComponent(cursor)
    );
    lock(false);
    if (!r.ok || !r.data) return toast.error('Không tải được trang tiếp theo.');
    const rows = r.data.items.map(display);
    itemsRef.current = items.length + rows.length;
    setItems(prev => [...prev, ...rows.filter(n => !prev.some(v => v.id === n.id))]);
    next(r.data.nextCursor);
  }
  const markRead = async (id: string) => {
    const res = await clientApi(`/me/notifications/${id}/mark-read`, { method: 'POST' });
    if (res.ok) {
      setItems(old => old.map(n => (n.id === id ? { ...n, read: true } : n)));
      notifyInbox();
    } else toast.error('Không đánh dấu được thông báo.');
  };

  const markAllRead = async () => {
    const res = await clientApi('/me/notifications/mark-all-read', { method: 'POST' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể đánh dấu tất cả đã đọc.');
      return;
    }
    toast.success('Đã đánh dấu tất cả thông báo là đã đọc.');
    setItems(old => old.map(n => ({ ...n, read: true })));
    notifyInbox();
  };

  const unreadCount = total;
  const visible = filter === 'UNREAD' ? items.filter(n => !n.read) : items;

  return (
    <BuyerAccountShell
      title="Thông báo của tôi"
      subtitle="Cập nhật trạng thái đơn hàng, báo giá nhu cầu và phản hồi khiếu nại theo thời gian thực."
      actions={
        unreadCount > 0 ? (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] hover:bg-[#FAF8F4]"
          >
            <CheckCheck
              className="h-4 w-4 text-[#047857]"
              aria-hidden="true"
            />
            <span>Đọc tất cả ({unreadCount})</span>
          </button>
        ) : null
      }
    >
      <PushPanel />
      <section
        className="rounded-[22px] border border-[#DEDAD1] bg-white p-6"
        data-testid="buyer-notifications-page"
      >
        <div className="flex items-center gap-2 border-b border-[#DEDAD1] pb-4">
          {(['ALL', 'UNREAD'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`h-9 rounded-full px-4 text-[13px] font-semibold transition-colors ${
                filter === tab
                  ? 'bg-[#047857] text-white'
                  : 'border border-[#DEDAD1] bg-white text-[#555C54] hover:bg-[#FAF8F4]'
              }`}
            >
              {tab === 'ALL' ? 'Tất cả' : `Chưa đọc (${unreadCount})`}
            </button>
          ))}
        </div>

        {error && (
          <p
            role="alert"
            className="py-3 text-red-800"
          >
            {error}
          </p>
        )}
        {loading ? (
          <p className="py-10 text-center text-[14px] text-[#555C54]">Đang tải thông báo...</p>
        ) : visible.length === 0 ? (
          <div className="py-12 text-center">
            <Bell
              className="mx-auto h-9 w-9 text-[#555C54]"
              aria-hidden="true"
            />
            <p className="mt-3 text-[15px] font-semibold text-[#252824]">
              {filter === 'UNREAD' ? (cursor&&unreadCount?'Tải thêm để xem các thông báo chưa đọc trước đó.':'Không còn thông báo chưa đọc') : 'Bạn chưa có thông báo nào'}
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[#DEDAD1]">
            {visible.map(n => {
              const href = n.deepLink;
              const unread = !n.read;
              return (
                <li
                  key={n.id}
                  id={'notice-' + n.id}
                  tabIndex={-1}
                  className={`flex flex-wrap items-start justify-between gap-3 py-4 focus:ring-2 focus:ring-emerald-600 ${
                    unread ? 'rounded-xl bg-[#E6F3EB]/35 px-3' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {unread && (
                        <span
                          className="h-2 w-2 rounded-full bg-[#047857]"
                          aria-label="Chưa đọc"
                        />
                      )}
                      <p className="text-[14px] font-bold text-[#252824]">
                        {n.title || n.type || 'Thông báo từ CoVie'}
                      </p>
                    </div>
                    {n.body && <p className="mt-1 text-[13px] text-[#555C54]">{n.body}</p>}
                    {n.createdAt && (
                      <p className="mt-1 text-[11px] text-[#555C54]">
                        {new Date(n.createdAt).toLocaleString('vi-VN')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {href && (
                      <Link
                        href={href}
                        onClick={() => {
                          if (unread) void markRead(n.id);
                        }}
                        className="rounded-full border border-[#DEDAD1] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#047857] hover:bg-[#FAF8F4]"
                      >
                        Xem chi tiết
                      </Link>
                    )}
                    {unread && (
                      <button
                        type="button"
                        onClick={() => void markRead(n.id)}
                        className="min-h-11 px-2 text-[13px] font-semibold text-[#555C54] hover:text-[#252824]"
                      >
                        Đã đọc
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {cursor && (
          <Button
            disabled={busy}
            variant="tonal"
            onClick={more}
          >
            Xem thêm thông báo
          </Button>
        )}
      </section>
    </BuyerAccountShell>
  );
}
