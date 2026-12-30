'use client';

import React, { useCallback, useEffect, useState } from 'react';

import { ArrowPath, BellAlert, Check } from '@medusajs/icons';
import Link from 'next/link';
import { toast } from '@/lib/notifications';

import { notifyInbox, useInboxEvents } from '@/components/pwa/inbox';
import { PushPanel } from '@/components/pwa/push-panel';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage
} from '@/components/seller-core/page-layouts';
import { clientApi } from '@/lib/covie-api';
import { display } from '@/lib/notices';

interface NotificationRow {
  id: string;
  eventType?: string;
  title?: string;
  body?: string;
  read?: boolean;
  readAt?: string | null;
  createdAt?: string;
  deepLink?: string | null;
}

/** Seller Notifications & Moderation Notices wired to /api/v1/me/notifications (S47, S64). */
export default function SellerNoticesPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useInboxEvents(useCallback(() => setRefreshTick(t => t + 1), []));
  useEffect(() => {
    const controller = new AbortController();
    clientApi<{ items?: NotificationRow[] } | NotificationRow[]>('/me/notifications?limit=30', {
      signal: controller.signal
    }).then(res => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(res.error || `Không thể tải thông báo (HTTP ${res.status})`);
        setItems([]);
      } else {
        setError(null);
        const list = Array.isArray(res.data) ? res.data : res.data?.items || [];
        setItems(list.map(display));
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [refreshTick]);

  const unreadCount = items.filter(n => !n.read && !n.readAt).length;

  const markRead = async (id: string) => {
    const res = await clientApi(`/me/notifications/${encodeURIComponent(id)}/mark-read`, {
      method: 'POST'
    });
    if (!res.ok) {
      toast.error(res.error || 'Không thể đánh dấu đã đọc.');
      return;
    }
    notifyInbox();
    setItems(prev =>
      prev.map(n => (n.id === id ? { ...n, read: true, readAt: new Date().toISOString() } : n))
    );
  };

  return (
    <SingleColumnPage>
      <div
        data-testid="seller-notices-page"
        className="flex flex-col gap-y-3"
      >
        <MercurPageHeader
          title="Thông báo vận hành &amp; Kiểm duyệt"
          subtitle="Theo dõi đơn mới, nhu cầu khách hàng phù hợp, khiếu nại và thông báo kiểm duyệt trực tiếp từ hệ thống (S47, S64)."
          badge={
            <MercurBadge tone={unreadCount > 0 ? 'orange' : 'neutral'}>{unreadCount} chưa đọc</MercurBadge>
          }
          actions={
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRefreshTick(t => t + 1);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          }
        />

        <PushPanel />
        <MercurContainer>
          {error ? (
            <div className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">{error}</div>
          ) : loading ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Đang tải hộp thư thông báo...
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              <BellAlert className="mx-auto mb-2 size-6 text-[var(--ms-fg-muted)]" />
              Hiện chưa có thông báo mới.
            </div>
          ) : (
            <div className="divide-y divide-[var(--ms-border-base)]">
              {items.map(n => {
                const isUnread = !n.read && !n.readAt;
                return (
                  <div
                    key={n.id}
                    className={`flex flex-wrap items-start justify-between gap-3 px-6 py-4 ${
                      isUnread ? 'bg-[var(--ms-bg-highlight)]/40' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-[var(--ms-fg-base)]">
                          {n.title || n.eventType || 'Thông báo hệ thống'}
                        </span>
                        {isUnread && <MercurBadge tone="blue">Mới</MercurBadge>}
                      </div>
                      {n.body && <p className="mt-1 text-[12px] text-[var(--ms-fg-subtle)]">{n.body}</p>}
                      {n.createdAt && (
                        <p className="mt-1 text-[11px] text-[var(--ms-fg-muted)]">
                          {new Date(n.createdAt).toLocaleString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh'
                          })}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {n.deepLink && (
                        <Link
                          href={n.deepLink}
                          onClick={() => {
                            if (isUnread) void markRead(n.id);
                          }}
                          className="text-[12px] font-medium text-[var(--ms-fg-interactive)] hover:underline"
                        >
                          Mở ngay
                        </Link>
                      )}
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className="inline-flex min-h-11 items-center gap-1 rounded border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2 text-[11px] text-[var(--ms-fg-base)]"
                        >
                          <Check className="size-3" /> Đã đọc
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </MercurContainer>
      </div>
    </SingleColumnPage>
  );
}
