"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CovieApiError } from "@/lib/api/api-error";
import { BookmarkSimple, ChatCircle, Heart, MapPin, Package, ShareNetwork, Storefront, Tag, Wrench } from "@phosphor-icons/react";
import type { components } from "@covie/api-client";
import type { MarketplaceViewMode } from "./marketplace-view-preference";
import { changeSocialReaction, isSignInRequired, socialErrorMessage } from "./social-api";
import { useSocialFeed } from "./social-feed";
import { SocialComments } from "./social-comments";
import { SocialPostContent } from "./social-post-content";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import styles from "./marketplace-view.module.css";

type Item = components["schemas"]["CatalogItemSummaryResponse"];

function formatMoney(item: Item): string {
  if (item.priceFrom?.amount == null) return "Giá liên hệ";
  const amount = new Intl.NumberFormat("vi-VN").format(item.priceFrom.amount);
  return amount + " " + (item.priceFrom.currency === "VND" || !item.priceFrom.currency ? "₫" : item.priceFrom.currency);
}

function formatDistance(meters?: number): string | null {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return null;
  return meters < 1000 ? Math.round(meters) + " m" : (meters / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " km";
}

export function MarketplaceProductCard({
  item,
  mode,
  href,
}: {
  item: Item;
  mode: MarketplaceViewMode;
  href?: string;
}) {
  const [shareMessage, setShareMessage] = useState<string>();
  const [socialError, setSocialError] = useState("");
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const { summaries, loading: socialLoading, failed: socialFailed, updateSummary, retry,
    previewsEnabled, previews, previewsLoading, previewsFailed, retryPreviews, revalidatePreview } = useSocialFeed();
  const preview = item.id ? previews[item.id] : undefined;
  const usePreview = mode === "social" && previewsEnabled;
  const social = item.id ? summaries[item.id] : undefined;
  const service = item.type === "SERVICE";
  const resale = item.listingKind === "RESALE";
  const kind = service ? "Dịch vụ" : resale ? "Thanh lý" : "Sản phẩm";
  const url = href ?? (item.id ? "/items/" + encodeURIComponent(item.id) : "/search");
  const name = item.name ?? kind;
  const distance = formatDistance(item.resolvedLocation?.distanceMeters);
  const merchantName = item.merchant?.name ?? "Người bán CoVie";

  async function share() {
    const canonical = new URL(url, window.location.origin).toString();
    setShareMessage(undefined);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: name, url: canonical });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(canonical);
        setShareMessage("Đã sao chép liên kết sản phẩm.");
        return;
      }
    } catch {
      // Rejected share or clipboard permission: do not claim success.
    }
    setShareMessage("Không thể chia sẻ tự động. Mở trang chi tiết để sao chép đường dẫn.");
  }

  async function react(kind: "likes" | "saves", selected: boolean) {
    if (!item.id || busy || !social) return;
    setBusy(true);
    setSocialError("");
    setSignIn(false);
    try {
      const confirmed = await changeSocialReaction(item.id, kind, !selected);
      if (confirmed) updateSummary(confirmed);
    } catch (error) {
      if (usePreview && error instanceof CovieApiError && error.status === 404) revalidatePreview(item.id);
      setSignIn(isSignInRequired(error));
      setSocialError(socialErrorMessage(error));
    } finally { setBusy(false); }
  }

  if (usePreview && previewsLoading) return <article className={`${styles.card} ${styles.social}`} aria-busy="true">
    <p className={`${styles.previewState} ${styles.previewLoadingHead}`} role="status">Đang tải nội dung bài đăng…</p>
    <div className={styles.media} aria-hidden="true" />
    <div className={styles.previewLoadingBody} aria-hidden="true" />
  </article>;
  if (usePreview && previewsFailed) return <article className={styles.card}>
    <div className={styles.previewState} role="alert">Không tải được nội dung bài đăng.
      <Button type="button" variant="ghost" size="sm" onClick={retryPreviews} aria-label="Thử lại nội dung bài đăng">Thử lại</Button>
    </div>
  </article>;
  if (usePreview && !preview) return null;

  return (
    <article className={[styles.card, mode === "social" ? styles.social : styles.catalog].join(" ")}>
      {mode === "social" && (
        <header className={styles.author}>
          <Storefront size={20} aria-hidden="true" />
          <span className={styles.authorName}>{merchantName}</span>
          {distance && <small>{distance}</small>}
        </header>
      )}
      {usePreview && preview ? <SocialPostContent caption={preview.socialCaption} media={preview.media ?? []} name={name} href={url} kind={kind} layout="collage" /> :
      <div className={styles.mediaWrap}>
        <Link className={styles.media} href={url} aria-label={"Xem " + name}>
          {item.primaryMedia?.url ? (
            <Image
              src={item.primaryMedia.url}
              alt={name}
              fill
              sizes={mode === "social" ? "(min-width: 1024px) 480px, 100vw" : "(min-width: 1200px) 25vw, (min-width: 640px) 50vw, 50vw"}
              unoptimized
            />
          ) : (
            <span className={styles.mediaFallback}>
              {service ? <Wrench size={32} aria-hidden="true" /> : resale ? <Tag size={32} aria-hidden="true" /> : <Package size={32} aria-hidden="true" />}
              <span>Chưa có ảnh</span>
            </span>
          )}
          <span className={styles.kind}>{kind}</span>
          {distance && (
            <span className={styles.buildingBadge} title={item.resolvedLocation?.name ?? undefined}>
              <MapPin size={11} weight="fill" aria-hidden="true" />
              <span>{distance}</span>
            </span>
          )}
        </Link>
        {mode === "catalog" && (
          <Link href={url} className={styles.hoverCtaOverlay} tabIndex={-1} aria-hidden="true">
            {service ? "Xem dịch vụ" : resale ? "Xem món đồ" : "Xem & Đặt"}
          </Link>
        )}
      </div>}
      <div className={styles.body}>
        <h3 className={styles.title}><Link href={url}>{name}</Link></h3>
        <Price amount={item.priceFrom?.amount} negotiableText="Giá liên hệ" size="md" className={styles.price} />
        {mode === "catalog" && <span className={styles.merchant}>{merchantName}</span>}
        <p className={styles.location}>
          <MapPin size={15} aria-hidden="true" />
          <span>{item.resolvedLocation?.name ?? "Chưa xác định vị trí"}{distance ? " · " + distance : ""}</span>
        </p>
        <div className={styles.footer}>
          {mode === "social" && (
            <>
              <div className={styles.interactions} aria-label="Tương tác cộng đồng">
                <button type="button" disabled={busy || !social || socialLoading}
                  aria-pressed={social?.liked ?? false}
                  title={social?.liked ? "Bỏ thích" : "Thích"}
                  aria-label={(social?.liked ? "Bỏ thích " : "Thích ") + name}
                  onClick={() => void react("likes", social?.liked ?? false)}>
                  <Heart size={20} weight={social?.liked ? "fill" : "regular"} aria-hidden="true" />
                  {social && <span>{social.likes}</span>}
                </button>
                <button type="button" disabled={!item.id}
                  aria-expanded={commentsOpen} aria-label={"Bình luận " + name}
                  onClick={() => setCommentsOpen((old) => !old)}>
                  <ChatCircle size={20} aria-hidden="true" />
                  {social && <span>{social.comments}</span>}
                </button>
                <button type="button" onClick={() => void share()} aria-label={"Chia sẻ " + name}>
                  <ShareNetwork size={20} aria-hidden="true" />
                </button>
                <button type="button" disabled={busy || !social || socialLoading}
                  aria-pressed={social?.saved ?? false}
                  title={social?.saved ? "Bỏ lưu" : "Lưu"}
                  aria-label={(social?.saved ? "Bỏ lưu " : "Lưu ") + name}
                  onClick={() => void react("saves", social?.saved ?? false)}>
                  <BookmarkSimple size={20} weight={social?.saved ? "fill" : "regular"} aria-hidden="true" />
                </button>
              </div>
              {socialLoading && <p className={styles.socialLoading} role="status">Đang đồng bộ tương tác…</p>}
              {socialFailed && <div className={styles.socialError} role="alert">
                Không tải được tương tác. <button type="button" onClick={retry}>Thử lại</button>
              </div>}
              {socialError && <p className={styles.socialError} role="alert">{socialError}
                {signIn && <> <Link href="/login">Đăng nhập</Link></>}
              </p>}
              {commentsOpen && item.id && (
                <SocialComments
                  key={item.id}
                  itemId={item.id}
                  productName={name}
                  onClose={() => setCommentsOpen(false)}
                />
              )}
            </>
          )}
          {shareMessage && <p className={styles.shareMessage} role="status">{shareMessage}</p>}
          <Link href={url} className={`${styles.cta} ${mode === "catalog" ? styles.ctaMobileOnly : ""}`}>
            {service ? "Xem dịch vụ" : resale ? "Xem món đồ" : "Xem & Đặt"}
          </Link>
        </div>
      </div>
    </article>
  );
}
