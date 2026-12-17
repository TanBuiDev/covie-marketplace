'use client';

import React, { useEffect, useState } from 'react';
import { ArrowPath, StarSolid } from '@medusajs/icons';
import { clientApi } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SectionRow,
  SingleColumnPage,
  TwoColumnPage,
} from '@/components/seller-core/page-layouts';

interface PublicMerchantReputation {
  name?: string;
  reputation?: {
    eligibleOrders?: number;
    completedOrders?: number;
    completionRateBasisPoints?: number;
    warningActive?: boolean;
  };
  rating?: {
    averageRating?: number;
    reviewCount?: number;
  };
}

interface ReviewItem {
  id: string;
  rating: number;
  comment?: string;
  reviewer?: { displayName?: string };
  createdAt?: string;
}

/** Seller Reputation & Reviews screen (S63, POL-07). */
export default function SellerReputationPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const [profile, setProfile] = useState<PublicMerchantReputation | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      clientApi<PublicMerchantReputation>(
        `/catalog/merchants/${encodeURIComponent(activeMerchant.id)}`,
        { signal: controller.signal }
      ),
      clientApi<{ items?: ReviewItem[] } | ReviewItem[]>(
        `/merchants/${encodeURIComponent(activeMerchant.id)}/reviews?limit=30`,
        { signal: controller.signal }
      ),
    ]).then(([pRes, rRes]) => {
      if (controller.signal.aborted) return;
      setProfile(pRes.ok ? pRes.data : null);
      const list = Array.isArray(rRes.data) ? rRes.data : rRes.data?.items || [];
      setReviews(list);
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  const rep = profile?.reputation;
  const eligible = rep?.eligibleOrders ?? 0;
  const hasEnoughData = eligible >= 3;
  const pct =
    hasEnoughData && typeof rep?.completionRateBasisPoints === 'number'
      ? `${(rep.completionRateBasisPoints / 100).toFixed(1)}%`
      : 'Chưa đủ dữ liệu';

  return (
    <SingleColumnPage>
      <div data-testid="seller-reputation-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Uy tín &amp; Đánh giá cửa hàng"
          subtitle="Hiển thị chỉ số hoàn tất đơn và đánh giá thực tế từ người mua (POL-07: không tự động khóa tài khoản · S63)."
          actions={
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          }
        />

        <TwoColumnPage>
          <TwoColumnPage.Main>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Đánh giá từ người mua ({reviews.length})
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                {loading ? (
                  <p className="p-8 text-center text-[13px] text-[var(--ms-fg-muted)]">
                    Đang tải đánh giá...
                  </p>
                ) : reviews.length === 0 ? (
                  <p className="p-8 text-center text-[13px] text-[var(--ms-fg-muted)]">
                    Cửa hàng chưa có đánh giá nào từ đơn hoàn tất.
                  </p>
                ) : (
                  reviews.map((rev) => (
                    <div key={rev.id} className="px-6 py-4 text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--ms-fg-base)]">
                          {rev.reviewer?.displayName || 'Người mua CoVie'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-amber-500">
                          <StarSolid className="size-3.5" /> {rev.rating}/5
                        </span>
                      </div>
                      {rev.comment && (
                        <p className="mt-1.5 text-[var(--ms-fg-subtle)]">{rev.comment}</p>
                      )}
                      {rev.createdAt && (
                        <p className="mt-1 text-[11px] text-[var(--ms-fg-muted)]">
                          {new Date(rev.createdAt).toLocaleString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                          })}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </MercurContainer>
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Chỉ số uy tín hiện tại
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                <SectionRow
                  title="Tỷ lệ hoàn tất"
                  value={
                    hasEnoughData ? (
                      <MercurBadge tone={rep?.warningActive ? 'orange' : 'green'}>{pct}</MercurBadge>
                    ) : (
                      <MercurBadge tone="neutral">Chưa đủ dữ liệu</MercurBadge>
                    )
                  }
                />
                <SectionRow
                  title="Đơn đủ điều kiện tính điểm"
                  value={`${rep?.completedOrders ?? 0} / ${eligible} đơn (tối thiểu 3 đơn)`}
                />
                <SectionRow
                  title="Điểm đánh giá trung bình"
                  value={
                    profile?.rating?.reviewCount
                      ? `${profile.rating.averageRating?.toFixed(1)} / 5 (${profile.rating.reviewCount} lượt)`
                      : 'Chưa có đánh giá'
                  }
                />
              </div>
            </MercurContainer>
          </TwoColumnPage.Sidebar>
        </TwoColumnPage>
      </div>
    </SingleColumnPage>
  );
}
