"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import type { components } from "@covie/api-client";
import { useEffect, useRef, useState } from "react";
import { ReportButton } from "@/features/reports/report-button";
import { Rating } from "@/components/ui/rating";
import { LoadMoreButton } from "@/components/ui/load-more-button";
import { listCatalogReviews, listMerchantReviews, type PublicReview } from "./review-api";

type ReviewPage = components["schemas"]["ReviewPageResponse"];

type ReviewListProps = {
  targetId: string;
  targetType: "CATALOG_ITEM" | "MERCHANT";
  contextMerchantId?: string;
  initialPage?: ReviewPage;
};

function starLabel(rating?: number) {
  if (rating == null) return "Chưa có điểm";
  const safe = Math.max(0, Math.min(5, Math.round(rating)));
  return `${"★".repeat(safe)}${"☆".repeat(5 - safe)}`;
}

export function ReviewList({ targetId, targetType, contextMerchantId, initialPage }: ReviewListProps) {
  const [items, setItems] = useState<PublicReview[]>(initialPage?.items ?? []);
  const [cursor, setCursor] = useState<string | undefined>(initialPage?.page?.nextCursor);
  const [loading, setLoading] = useState(!initialPage);
  const [error, setError] = useState<string>();
  const requestGeneration = useRef(0);

  async function fetchPage(next?: string) {
    return targetType === "MERCHANT"
      ? listMerchantReviews(targetId, next)
      : listCatalogReviews(targetId, next);
  }

  async function load(next?: string) {
    const generation = ++requestGeneration.current;
    setLoading(true);
    setError(undefined);
    try {
      const page = await fetchPage(next);
      if (generation !== requestGeneration.current) return;
      setItems((current) => next ? [...current, ...(page.items ?? [])] : (page.items ?? []));
      setCursor(page.page?.nextCursor);
    } catch {
      if (generation !== requestGeneration.current) return;
      setError("Không thể tải đánh giá.");
    } finally {
      if (generation === requestGeneration.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (initialPage) return;
    void load();
    return () => { requestGeneration.current += 1; };
    // target changes remount at route level; avoid duplicate request from function identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId, targetType]);

  const rating = initialPage?.rating;

  return (
    <section className="review-list" aria-labelledby={`review-list-title-${targetId}`}>
      <header className="review-list__header">
        <div>
          <h2 id={`review-list-title-${targetId}`}>Đánh giá từ người mua</h2>
          {rating?.reviewCount ? <p>{rating.averageRating?.toLocaleString("vi-VN") ?? "—"}/5 · {rating.reviewCount.toLocaleString("vi-VN")} đánh giá</p> : null}
        </div>
      </header>

      {error ? <p className="form-alert" role="alert">{error}</p> : null}
      {loading && !items.length ? <p className="review-list__loading">Đang tải đánh giá…</p> : null}
      {!loading && !items.length && !error ? <p className="review-list__empty">Chưa có đánh giá công khai.</p> : null}

      <div className="review-list__items">
        {items.map((review) => (
          <article className="review-card" key={review.id}>
            <div className="review-card__topline">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Rating
                  value={review.rating ?? 0}
                  readOnly
                  size="sm"
                  ariaLabel={review.rating != null ? `${review.rating} trên 5 sao` : "Chưa có điểm đánh giá"}
                />
                <span>{review.reviewer?.displayName ?? "Người mua CoVie"}</span>
              </div>
              {review.id ? <ReportButton targetType="REVIEW" targetId={review.id} contextMerchantId={contextMerchantId} label="Báo cáo đánh giá" /> : null}
            </div>
            {review.comment ? <p>{review.comment}</p> : <p className="review-card__muted">Người mua không để lại bình luận.</p>}
            <small>{review.verifiedPurchase ? "Đã mua hàng" : "Đánh giá công khai"}{review.createdAt ? ` · ${new Date(review.createdAt).toLocaleDateString("vi-VN")}` : ""}</small>
          </article>
        ))}
      </div>

      {cursor ? (
        <LoadMoreButton
          hasMore={Boolean(cursor)}
          loading={loading}
          onLoadMore={() => void load(cursor)}
          label="Xem thêm đánh giá"
          loadingLabel="Đang tải…"
          showEndMessage={false}
        />
      ) : null}
    </section>
  );
}
