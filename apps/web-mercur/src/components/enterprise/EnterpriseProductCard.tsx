'use client';

import { isPublicBrowseScope } from '@/lib/covie-areas';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Heart, ShoppingCart, Star } from 'lucide-react';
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
import { homeCardImageProps } from '@/lib/home-card-images';
import { useStorefront } from './StorefrontContext';

interface EnterpriseProductCardProps {
  item: CovieCatalogItem;
  rating?: ItemRatingSummary;
  hideMerchantName?: boolean;
  imageSizes?: string;
}

export function EnterpriseProductCard({
  item,
  rating,
  hideMerchantName = false,
  imageSizes,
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
  const openDetail = isService || sample || inStock === undefined;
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
      `/catalog/items/${encodeURIComponent(item.id)}?lat=${activeArea.lat}&lng=${activeArea.lng}`
    );
    const availableVariants = (detailRes.data?.variants || []).filter((v) => v.offer?.available);
    const lowestVar = availableVariants
      .slice()
      .sort((a, b) => (a.offer?.price?.amount ?? Infinity) - (b.offer?.price?.amount ?? Infinity))[0];

    const locVarId = lowestVar?.offer?.locationVariantId;
    if (locVarId) {
      const ok = await addToCart(locVarId, 1, item.name);
      if (ok) {
        setJustAdded(true);
        setTimeout(() => setJustAdded(false), 1600);
      }
    } else {
      router.push(`/products/${item.id}`);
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
      className="group relative flex flex-col justify-between overflow-hidden rounded-[20px] border border-[#DEDAD1] bg-white transition-colors duration-150 hover:border-[#797F75]/65"
    >
      {/* 1. Full-bleed 4:3 Image -> 2. Name -> 3. Fulfillment/Booking -> 4. Secondary Meta */}
      <Link
        href={`/products/${item.id}`}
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
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F1EEE8]">
          <img
            {...homeCardImageProps(imgSrc, imageSizes)}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
          />
          {badgeLabel && <span
            className={`absolute left-3 top-3 inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold shadow-[0_1px_3px_rgba(37,40,36,0.1)] backdrop-blur-xs ${badgeClass}`}
          >
            {badgeLabel}
          </span>}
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
      <div className="mt-3.5 flex items-end justify-between gap-2 border-t border-[#DEDAD1]/80 px-4 py-3.5">
        <div className="min-w-0">
          <span className="block text-[11px] font-medium text-[#555C54]">Giá từ</span>
          <span className="block text-[18px] leading-6 font-bold tracking-[-0.02em] tabular-nums text-[#252824]">
            {formatVnd(item.priceFrom?.amount)}
          </span>
        </div>

        {openDetail ? (
          <Link
            href={`/products/${item.id}`}
            aria-label={`${detailLabel}: ${item.name}`}
            data-testid={isService ? 'card-choose-package' : 'card-view-product'}
            className="inline-flex h-10 min-w-[106px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#86C9A5] bg-[#E6F3EB] px-3.5 text-[13px] font-semibold text-[#065F46] transition-colors duration-150 hover:border-[#047857] hover:bg-[#047857] hover:text-white"
          >
            <span>{detailLabel}</span>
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
      </div>
    </article>
  );
}
