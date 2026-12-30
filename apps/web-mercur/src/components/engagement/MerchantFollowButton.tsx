'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, Store, UserPlus, Users } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

interface FollowSummaryPayload {
  merchantId: string;
  followerCount: number;
  following: boolean;
}

export function MerchantFollowButton({
  merchantId,
  merchantName,
}: {
  merchantId: string;
  merchantName: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useStorefront();
  const [summary, setSummary] = useState<FollowSummaryPayload | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch(`/api/v1/catalog/merchants/${encodeURIComponent(merchantId)}/follow-summary`, {
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<FollowSummaryPayload>) : null))
      .then((data) => {
        if (active && data) setSummary(data);
      })
      .catch(() => {
        // non-fatal public read
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [merchantId, user?.id]);

  const handleToggle = async () => {
    if (!user) {
      const nextUrl = encodeURIComponent(pathname || `/sellers/${merchantId}`);
      toast.info('Vui lòng đăng nhập để theo dõi cửa hàng.', {
        action: {
          label: 'Đăng nhập',
          onClick: () => router.push(`/login?returnTo=${nextUrl}`),
        },
      });
      return;
    }
    if (busy) return;
    setBusy(true);
    const currentlyFollowing = Boolean(summary?.following);
    if (currentlyFollowing) {
      const res = await clientApi(`/me/follows/merchants/${encodeURIComponent(merchantId)}`, {
        method: 'DELETE',
      });
      setBusy(false);
      if (!res.ok) {
        toast.error(res.error || 'Không thể hủy theo dõi cửa hàng.');
        return;
      }
      setSummary((prev) => ({
        merchantId,
        following: false,
        followerCount: Math.max(0, (prev?.followerCount ?? 1) - 1),
      }));
      toast.success(`Đã bỏ theo dõi ${merchantName}`);
      return;
    }

    const res = await clientApi<FollowSummaryPayload>(
      `/me/follows/merchants/${encodeURIComponent(merchantId)}`,
      { method: 'PUT' }
    );
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể theo dõi cửa hàng lúc này.');
      return;
    }
    if (res.data) {
      setSummary(res.data);
    } else {
      setSummary((prev) => ({
        merchantId,
        following: true,
        followerCount: (prev?.followerCount ?? 0) + 1,
      }));
    }
    toast.success(`Đang theo dõi ${merchantName}`);
  };

  const following = Boolean(summary?.following);

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={busy}
        aria-pressed={following}
        data-testid="merchant-follow-btn"
        className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors duration-150 disabled:opacity-60 ${
          following
            ? 'border border-[#047857] bg-[#E6F3EB] text-[#047857] hover:bg-[#D4ECDE]'
            : 'bg-[#047857] text-white hover:bg-[#065F46]'
        }`}
      >
        {following ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : (
          <UserPlus className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{following ? 'Đang theo dõi' : 'Theo dõi cửa hàng'}</span>
      </button>

      {summary !== null && (
        <span
          data-testid="merchant-follower-count"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-3.5 text-[13px] font-medium text-[#252824]"
        >
          {summary.followerCount > 0 ? (
            <Users className="h-4 w-4 text-[#047857]" aria-hidden="true" />
          ) : (
            <Store className="h-4 w-4 text-[#555C54]" aria-hidden="true" />
          )}
          <span className="tabular-nums">{summary.followerCount} người theo dõi</span>
        </span>
      )}
    </div>
  );
}
