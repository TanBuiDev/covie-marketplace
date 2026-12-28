'use client';

import { isPublicBrowseScope } from '@/lib/covie-areas';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Heart, ShoppingCart, Star, Zap } from 'lucide-react';
import {
  clientApi,
  CovieCatalogItem,
  CovieItemDetail,
  formatDistance,
  formatVnd,
  ItemRatingSummary,
  resolveItemImage,
} from '@/lib/covie-api';
import { isShowcaseStockItem } from '@/lib/catalog-example-availability';
import exampleScores from '@/lib/catalog-example-review-scores.json';
import { CatalogDataInfo } from './CatalogExampleReviews';
import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import { useStorefront } from './StorefrontContext';
import { catalogProductHref } from '@/lib/catalog-promotion';
import { useCatalogPromotion } from '@/lib/use-catalog-promotion';
import styles from './promotional-product-card.module.css';

interface EnterpriseProductCardProps {
  item: CovieCatalogItem;
  rating?: ItemRatingSummary;
  hideMerchantName?: boolean;
  imageSizes?: string;
  imageLoading?: "lazy" | "eager";
}

export function EnterpriseProductCard({
  item,
  rating,
  hideMerchantName = false,
  imageSizes,
  imageLoading,
}: EnterpriseProductCardProps) {
  const router = useRouter();
  const { addToCart, activeArea, isItemFavorited, ensureFavoriteHydrated, toggleFavorite } =
    useStorefront();
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [togglingFav, setTogglingFav] = useState(false);

  useEffect(() => {
    ensureFavoriteHydrated(item.id);
  }, [item.id, ensureFavoriteHydrated]);

  const favorited = isItemFavorited(item.id);

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (togglingFav) return;
    setTogglingFav(true);
    await toggleFavorite(item.id, item.name);
    setTogglingFav(false);
  };

  const imgSrc = resolveItemImage(item);
  const dist = isPublicBrowseScope(activeArea) ? null : formatDistance(item.resolvedLocation?.distanceMeters);
  const isService = item.type === 'SERVICE';
  const isResale = item.listingKind === 'RESALE';

  // Do not turn listingKind into an unsupported certification claim.
  const badgeLabel = isResale ? 'Thanh lý' : isService ? 'Dịch vụ' : null;
  const sample = isShowcaseStockItem(item.id);
  const inStock = 'inStock' in item && typeof item.inStock === 'boolean' ? item.inStock : undefined;
  const exampleScore = rating?.reviewCount === 0 && Object.hasOwn(exampleScores, item.id)
    ? (exampleScores as Record<string, number>)[item.id] : null;
  const promotion = useCatalogPromotion(!sample && !isService && inStock !== false && item.locationId && item.variantId ? item.promotion : null, item.priceFrom);
  const isPromotional = promotion !== null;
  const productHref = catalogProductHref(item.id, item.locationId, item.variantId);
  // Exact location+variant is bound to a sale card. Navigate instead of adding
  // an arbitrary cheaper base-price variant; PDP checks availability again.
  const openDetail = isPromotional || isService || sample || inStock === undefined;
  const detailLabel = isService ? 'Chọn gói' : 'Xem sản phẩm';
  const badgeClass = isService
    ? 'bg-white/95 text-[#065F46] border border-[#DEDAD1]/80'
    : isResale
    ? 'bg-[#FFF1CF]/95 text-[#704800] border border-[#EED394]/80'
    : 'bg-white/95 text-[#252824] border border-[#DEDAD1]/80';

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (adding || openDetail || !inStock) return;
    setAdding(true);
    const detailRes = await clientApi<CovieItemDetail>(
      `/catalog/items/${encodeURIComponent(item.id)}?lat=${activeArea.lat}&lng=${activeArea.lng}${item.locationId && item.variantId ? '&locationId=' + encodeURIComponent(item.locationId) : ''}`
    );
    const availableVariants = (detailRes.data?.variants || []).filter((v) => v.offer?.available);
    const lowestVar = item.locationId && item.variantId
      ? (detailRes.data?.resolvedLocation?.id === item.locationId
        ? availableVariants.find(v => v.id === item.variantId)
        : undefined)
      : availableVariants.slice().sort((a, b) => (a.offer?.price?.amount ?? Infinity) - (b.offer?.price?.amount ?? Infinity))[0];

    const locVarId = lowestVar?.offer?.locationVariantId;
    if (locVarId) {
      const ok = await addToCart(locVarId, 1, item.name);
      if (ok) {
        setJustAdded(true);
        setTimeout(() => setJustAdded(false), 1600);
      }
    } else {
      router.push(productHref);
    }
    setAdding(false);
  };

  // Fulfillment / booking summary line
  const fulfillmentLine = isService
    ? 'Dịch vụ theo gói · Xác nhận lịch khi đặt'
    : isResale
    ? 'Đồ thanh lý chọn lọc · Giao hoặc tự đến lấy'
    : 'Giao tận nơi hoặc tự đến lấy';

  // Secondary metadata line (shop + distance without duplicating shop name on seller page)
  const secondaryMeta = hideMerchantName
    ? [item.resolvedLocation?.name, dist].filter(Boolean).join(' · ')
    : [item.merchant?.name || 'Đối tác CoVie', dist].filter(Boolean).join(' · ');

  return (
    <article
      data-testid="enterprise-product-card"
      className={`group relative flex flex-col justify-between overflow-hidden rounded-[20px] border border-[#DEDAD1] bg-white transition-colors duration-150 hover:border-[#797F75]/65${isPromotional ? ' ' + styles.card : ''}`}
      data-promotion={isPromotional ? 'active' : undefined}
    >
      {/* 1. Full-bleed 4:3 Image -> 2. Name -> 3. Fulfillment/Booking -> 4. Secondary Meta */}
      <Link
        href={productHref}
        prefetch={false}
        onClick={() => {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem(
              `covie_scroll_${window.location.pathname}${window.location.search}`,
              String(window.scrollY)
            );
          }
        }}
        className="block flex-1"
      >
        <div
          data-catalog-media-frame="card"
          data-promotion-media={isPromotional ? 'true' : undefined}
          className={`covie-catalog-media-frame covie-catalog-media-card relative aspect-[4/3] w-full overflow-hidden${isPromotional ? " " + styles.media : ""}`}
        >
          <CatalogMediaImage
            src={imgSrc}
            surface="card"
            contentType={item.type}
            sizes={imageSizes}
            loading={imageLoading}
            alt=""
            aria-hidden="true"
            className="h-full w-full"
          />
          {badgeLabel && <span
            className={`absolute left-3 top-3 inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold shadow-[0_1px_3px_rgba(37,40,36,0.1)] backdrop-blur-xs ${badgeClass}${isPromotional ? " " + styles.lowerBadge : ""}`}
          >
            {badgeLabel}
          </span>}
          {promotion && <>
            <span className={styles.ribbon} data-testid="promo-ribbon">
              <span className={styles.ribbonFace}><Zap className={styles.bolt} size={16} fill="currentColor" aria-hidden="true" /> Ưu đãi</span>
            </span>
            <span className={styles.seal} data-testid="promo-percentage" aria-label={promotion.percent > 0 ? `Giảm ${promotion.percent}%` : 'Giảm dưới 1%'}>
              <svg viewBox="0 0 100 84" aria-hidden="true" className={styles.sealShape}>
                <path d="M50 5 Q56 0 64 8 Q70 13 78 11 Q87 11 88 22 Q89 29 96 34 Q102 42 95 49 Q90 55 90 65 Q90 73 81 73 Q71 72 65 78 Q56 88 49 80 Q42 74 33 80 Q24 83 20 74 Q17 67 8 64 Q0 59 6 51 Q11 42 4 35 Q0 27 9 22 Q19 17 20 10 Q23 2 33 8 Q43 13 50 5Z" fill="#fff2dd" stroke="#eda75d" strokeWidth="3" />
                <path d="M50 5 Q56 0 64 8 Q70 13 78 11 Q87 11 88 22 Q89 29 96 34 Q102 42 95 49 Q90 55 90 65 Q90 73 81 73 Q71 72 65 78 Q56 88 49 80 Q42 74 33 80 Q24 83 20 74 Q17 67 8 64 Q0 59 6 51 Q11 42 4 35 Q0 27 9 22 Q19 17 20 10 Q23 2 33 8 Q43 13 50 5Z" fill="none" stroke="#fffafb" strokeWidth="1.5" transform="translate(3 2.5) scale(.94)"/>
              </svg>
              <strong>{promotion.percent > 0 ? `−${promotion.percent}%` : '<1%'}</strong>
            </span>
          </>}

        </div>

        <div className="px-4 pt-3.5">
          {/* Reserve 2-line min-height so 1-line & 2-line titles share identical alignment across a row */}
          <h3 className="line-clamp-2 min-h-[44px] text-[15px] leading-[22px] font-medium tracking-[-0.005em] text-[#252824] transition-colors duration-150 group-hover:text-[#047857]">
            {item.name}
          </h3>

          <p className="mt-1 line-clamp-1 text-[13px] leading-5 text-[#555C54]">
            {fulfillmentLine}
          </p>

        </div>
      </Link>
          <button
            type="button"
            onClick={handleToggleFavorite}
            disabled={togglingFav}
            aria-label={favorited ? `Bỏ yêu thích ${item.name}` : `Yêu thích ${item.name}`}
            aria-pressed={favorited}
            data-testid="product-favorite-btn"
            className={`absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-full border shadow-[0_1px_4px_rgba(37,40,36,0.12)] transition-colors duration-150 ${
              favorited
                ? 'border-[#F2B8B5] bg-white text-[#C62828]'
                : 'border-[#DEDAD1] bg-white/95 text-[#555C54] hover:border-[#047857] hover:text-[#047857]'
            }`}
          >
            <Heart
              className={`h-4 w-4 ${favorited ? 'fill-[#C62828] text-[#C62828]' : ''}`}
              aria-hidden="true"
            />
          </button>
      <div className="px-4">
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[13px] leading-5 text-[#555C54]">
            <span className="truncate">{secondaryMeta}</span>
            {rating !== undefined && (
              <span
                className="inline-flex max-w-full flex-wrap items-center gap-1 text-[12px]"
                data-testid="card-rating"
              >
                {rating.reviewCount > 0 ? (
                  <>
                    <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" aria-hidden="true" />
                    <span className="font-semibold tabular-nums text-[#252824]">
                      {rating.averageRating.toFixed(1)}
                    </span>
                    <span className="text-[#555C54]">({rating.reviewCount})</span>
                  </>
                ) : exampleScore != null ? (
                  <span data-testid="card-example-rating" className="inline-flex max-w-full flex-wrap items-center gap-1 text-[#555C54]" aria-describedby="catalog-data-disclosure">
                    <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" aria-hidden="true" />
                    <strong className="tabular-nums text-[#252824]">{exampleScore.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</strong>
                    <CatalogDataInfo kind="reviews" />
                  </span>
                ) : (
                  <span className="text-[#555C54]">Chưa có đánh giá từ người mua</span>
                )}
              </span>
            )}
          </div>
      </div>

      {/* Aligned Price + Action Baseline */}
      <div className={`mt-3.5 flex items-end justify-between gap-2 border-t border-[#DEDAD1]/80 px-4 py-3.5${isPromotional ? " " + styles.priceArea : ""}`}>
        <div className="min-w-0">
          {promotion ? (
            <div className={styles.prices} data-testid="promo-price-info" title="Ưu đãi tự động khi thanh toán cho 1 sản phẩm">
              <del className={styles.original}><span className="sr-only">Giá gốc </span>{formatVnd(promotion.original)}</del>
              <strong className={styles.salePrice}><span className="sr-only">Giá ưu đãi </span>{formatVnd(promotion.discounted)}</strong>
              <span className={styles.saving} aria-label={`Tiết kiệm ${formatVnd(promotion.saving)} khi thanh toán đơn 1 sản phẩm`}><span className={styles.savingLabel}>Tiết kiệm </span><span className={styles.savingCompact}>Bớt </span><span className={styles.savingTiny}>−</span>{formatVnd(promotion.saving)}<span className={styles.each}> (1 sp)</span></span>
            </div>
          ) : <>
            <span className="block text-[11px] font-medium text-[#555C54]">Giá từ</span>
            <span className="block text-[18px] leading-6 font-bold tracking-[-0.02em] tabular-nums text-[#252824]">
              {formatVnd(item.priceFrom?.amount)}
            </span>
          </>}
        </div>

        {openDetail ? (
          <Link
            href={productHref}
        prefetch={false}
            aria-label={`${detailLabel}: ${item.name}`}
            data-testid={isService ? 'card-choose-package' : 'card-view-product'}
            className={`inline-flex h-10 min-w-[106px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#86C9A5] bg-[#E6F3EB] px-3.5 text-[13px] font-semibold text-[#065F46] transition-colors duration-150 hover:border-[#047857] hover:bg-[#047857] hover:text-white${isPromotional ? " " + styles.cta : ""}`}
          >
            <span className={isPromotional ? styles.ctaLabel : undefined}>{detailLabel}</span>
            {isPromotional && <span className={styles.ctaCompact} aria-hidden="true">Xem</span>}
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : (
          <button
            type="button"
            disabled={adding || !inStock}
            onClick={handleQuickAdd}
            aria-label={inStock ? `Thêm ${item.name} vào giỏ` : `${item.name}: Tạm hết hàng`}
            data-testid="card-add-to-cart"
            className={`inline-flex h-10 min-w-[106px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-[#EBE9E3] disabled:text-[#62685F] ${
              justAdded
                ? 'bg-[#047857] text-white'
                : 'border border-[#DEDAD1] bg-[#F1EEE8] text-[#252824] hover:border-[#047857] hover:bg-[#047857] hover:text-white'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Đã thêm</span>
              </>
            ) : (
              <>
                <ShoppingCart className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{!inStock ? 'Tạm hết hàng' : adding ? 'Đang thêm...' : 'Thêm giỏ'}</span>
              </>
            )}
          </button>
        )}
        {isPromotional && <svg viewBox="0 0 320 8" preserveAspectRatio="none" aria-hidden="true" className={styles.wave}><path d="M0 5 C75 -1 116 9 182 7 S267 0 320 1 V8 H0Z" fill="currentColor" /></svg>}
      </div>
    </article>
  );
}
