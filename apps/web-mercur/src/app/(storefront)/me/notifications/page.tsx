'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';

interface NotificationItem {
  id: string;
  type?: string;
  title?: string;
  body?: string;
  message?: string;
  readAt?: string | null;
  createdAt?: string;
  referenceId?: string | null;
  referenceType?: string | null;
}

function resolveNotificationHref(n: NotificationItem): string | null {
  if (!n.referenceId) return null;
  const rt = (n.referenceType || n.type || '').toUpperCase();
  if (rt.includes('ORDER')) return `/orders/${n.referenceId}`;
  if (rt.includes('NEED')) return `/needs/${n.referenceId}`;
  return null;
}

export default function BuyerNotificationsPage() {
  const { user } = useStorefront();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    clientApi<{ items?: NotificationItem[] } | NotificationItem[]>('/me/notifications?limit=40', {
      signal: controller.signal,
    }).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setItems(Array.isArray(res.data) ? res.data : res.data.items || []);
      }
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, refreshTick]);

  const markRead = async (id: string) => {
    const res = await clientApi(`/me/notifications/${id}/read`, { method: 'POST' });
    if (res.ok) setRefreshTick((t) => t + 1);
  };

  const markAllRead = async () => {
    const res = await clientApi('/me/notifications/read-all', { method: 'POST' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể đánh dấu tất cả đã đọc.');
      return;
    }
    toast.success('Đã đánh dấu tất cả thông báo là đã đọc.');
    setRefreshTick((t) => t + 1);
  };

  const unreadCount = items.filter((n) => !n.readAt).length;
  const visible = filter === 'UNREAD' ? items.filter((n) => !n.readAt) : items;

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
            <CheckCheck className="h-4 w-4 text-[#047857]" aria-hidden="true" />
            <span>Đọc tất cả ({unreadCount})</span>
          </button>
        ) : null
      }
    >
      <section
        className="rounded-[22px] border border-[#DEDAD1] bg-white p-6"
        data-testid="buyer-notifications-page"
      >
        <div className="flex items-center gap-2 border-b border-[#DEDAD1] pb-4">
          {(['ALL', 'UNREAD'] as const).map((tab) => (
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
              {tab === 'ALL' ? `Tất cả (${items.length})` : `Chưa đọc (${unreadCount})`}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="py-10 text-center text-[14px] text-[#555C54]">Đang tải thông báo...</p>
        ) : visible.length === 0 ? (
          <div className="py-12 text-center">
            <Bell className="mx-auto h-9 w-9 text-[#555C54]" aria-hidden="true" />
            <p className="mt-3 text-[15px] font-semibold text-[#252824]">
              {filter === 'UNREAD' ? 'Không còn thông báo chưa đọc' : 'Bạn chưa có thông báo nào'}
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[#DEDAD1]">
            {visible.map((n) => {
              const href = resolveNotificationHref(n);
              const unread = !n.readAt;
              return (
                <li
                  key={n.id}
                  className={`flex flex-wrap items-start justify-between gap-3 py-4 ${
                    unread ? 'rounded-xl bg-[#E6F3EB]/35 px-3' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {unread && <span className="h-2 w-2 rounded-full bg-[#047857]" aria-label="Chưa đọc" />}
                      <p className="text-[14px] font-bold text-[#252824]">
                        {n.title || n.type || 'Thông báo từ CoVie'}
                      </p>
                    </div>
                    {(n.body || n.message) && (
                      <p className="mt-1 text-[13px] text-[#555C54]">{n.body || n.message}</p>
                    )}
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
                        className="rounded-full border border-[#DEDAD1] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#047857] hover:bg-[#FAF8F4]"
                      >
                        Xem chi tiết
                      </Link>
                    )}
                    {unread && (
                      <button
                        type="button"
                        onClick={() => void markRead(n.id)}
                        className="text-[12px] font-semibold text-[#555C54] hover:text-[#252824]"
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
      </section>
    </BuyerAccountShell>
  );
}
