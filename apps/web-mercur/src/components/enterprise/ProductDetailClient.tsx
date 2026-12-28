'use client';

import { isPublicBrowseScope } from '@/lib/covie-areas';

import {SlotPicker} from "@/components/appointments/booking"
import React, { useCallback,useEffect, useId, useMemo, useState } from 'react';

import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Tag,
  X
} from 'lucide-react';
import Link from 'next/link';

import { RememberView } from '@/components/buyer/shopping';
import { ChatStart } from '@/components/chat/chat-links';
import { ImageLightbox } from '@/components/commerce/ImageLightbox';
import { QuantityInput } from '@/components/commerce/QuantityInput';
import {
  completionRatePercent,
  CovieItemDetail,
  CovieReview,
  formatDistance,
  formatVnd,
  ItemRatingSummary,
  resolveItemImage,
  ShoppingCard
} from '@/lib/covie-api';

import { exampleVariantStock, isShowcaseStockItem } from '@/lib/catalog-example-availability';
import { CatalogDataInfo, CatalogExampleReviews } from './CatalogExampleReviews';
import type { CatalogExampleReview } from '@/lib/catalog-example-reviews';
import type { CatalogReadFailure } from '@/lib/catalog-read';
import { CatalogReadRecovery } from './CatalogReadRecovery';
import { EnterpriseProductCard } from './EnterpriseProductCard';
import { useStorefront } from './StorefrontContext';
import { useCatalogPromotion } from '@/lib/use-catalog-promotion';

import type { CatalogDescriptionFacts } from '@/lib/covie/catalog-description-facts';
import { CatalogDescriptionDetails } from './CatalogDescriptionDetails';

interface ProductDetailClientProps {
  descriptionFacts?: CatalogDescriptionFacts;
  item: CovieItemDetail;
  reviews: { items: CovieReview[]; averageRating: number; reviewCount: number; failure?: CatalogReadFailure };
  exampleReviews?: readonly CatalogExampleReview[];
  relatedItems: ShoppingCard[];
  ratingsByItemId: Record<string, ItemRatingSummary>;
  initialVariantId?: string;
}

export function ProductDetailClient({
  item,
  descriptionFacts,
  reviews,
  exampleReviews = [],
  relatedItems,
  ratingsByItemId,
  initialVariantId
}: ProductDetailClientProps) {
  const {
    addToCart,
    activeArea,
    isMutatingCart,
    cartError,
    isItemFavorited,
    ensureFavoriteHydrated,
    toggleFavorite
  } = useStorefront();
  const showExampleReviews = !reviews.failure && reviews.reviewCount === 0 && reviews.items.length === 0 && exampleReviews.length > 0;
  const sampleAverage = showExampleReviews ? (exampleReviews.reduce((sum, row) => sum + row.score, 0) / exampleReviews.length).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
  const variantGroupLabelId = useId();
  const [justAddedPrimary, setJustAddedPrimary] = useState(false);
  const [togglingFav, setTogglingFav] = useState(false);

  useEffect(() => {
    ensureFavoriteHydrated(item.id);
  }, [item.id, ensureFavoriteHydrated]);

  const favorited = isItemFavorited(item.id);
  const [start,chooseTime]=useState('')
 const [required,requireTime]=useState(true)
 const selectSlot=useCallback((value:string,mandatory:boolean)=>{chooseTime(value);requireTime(mandatory)},[])

  const isService = item.type === 'SERVICE';
  const isResale = item.listingKind === 'RESALE';

  const sample = !isService && isShowcaseStockItem(item.id);
  const canInspect = useCallback((variant: CovieItemDetail['variants'][number]) =>
    sample ? variant.offer != null && exampleVariantStock(item.id, variant.id) != null : Boolean(variant.offer?.available),
    [sample, item.id]);

  // Sort variants ascending by available price so starting selection matches card "Giá từ"
  const orderedVariants = useMemo(() => {
    return item.variants.slice().sort((a, b) => {
      const aAvail = a.offer?.available ? 0 : 1;
      const bAvail = b.offer?.available ? 0 : 1;
      if (aAvail !== bAvail) return aAvail - bAvail;
      return (a.offer?.price?.amount ?? Infinity) - (b.offer?.price?.amount ?? Infinity);
    });
  }, [item.variants]);

  const initialVariant = useMemo(() => {
    if (initialVariantId) {
      const matched = orderedVariants.find(v => v.id === initialVariantId && canInspect(v));
      if (matched) return matched;
    }
    return orderedVariants.find(canInspect) || orderedVariants[0] || null;
  }, [initialVariantId, orderedVariants, canInspect]);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(initialVariant?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [openAccordion, setOpenAccordion] = useState<string>('specs');

  const selectedVariant = useMemo(
    () => orderedVariants.find(v => v.id === selectedVariantId) || orderedVariants[0] || null,
    [orderedVariants, selectedVariantId]
  );

  const primaryImg = resolveItemImage(item);
  const galleryImages =
    item.media && item.media.length > 0
      ? item.media
          .map(m => (m.id ? `/api/v1/catalog/items/${item.id}/images/${m.id}` : m.url))
          .filter(Boolean)
      : [primaryImg];

  const exampleStock = sample && selectedVariant?.offer ? exampleVariantStock(item.id, selectedVariant.id) : null;
  const maxQuantity = sample ? exampleStock ?? 0 : selectedVariant?.offer?.available ? selectedVariant.offer.stockQuantity ?? 99 : 0;
  const effectiveQuantity = Math.min(quantity, Math.max(0, maxQuantity));

  const activePrice = selectedVariant?.offer?.price?.amount ?? null;
  const selectedPromotion = useCatalogPromotion(
    !sample && !isService && selectedVariant?.offer?.available ? selectedVariant.offer.promotion : null,
    selectedVariant?.offer?.price
  );
  const prepMinutes = selectedVariant?.offer?.preparationTimeMinutes;
  const dist = isPublicBrowseScope(activeArea) ? null : formatDistance(item.resolvedLocation?.distanceMeters);
  const compRate = completionRatePercent(item.merchant.reputation?.completionRateBasisPoints);

  const sameShopItems = relatedItems.filter(r => r.reason === 'SHOP');
  const otherDiscoverItems = relatedItems.filter(r => r.reason === 'RELATED');
  const pairs = relatedItems.filter(r => r.reason === 'PAIR');

  const handleAddPrimary = async () => {
    const locVarId = selectedVariant?.offer?.locationVariantId;
    if (sample || !locVarId || !selectedVariant?.offer?.available || (!isService && effectiveQuantity < 1)) return;
    const label = selectedVariant?.name ? `${item.name} (${selectedVariant.name})` : item.name;
    const ok = await addToCart(locVarId, isService ? 1 : effectiveQuantity, label);
    if (ok) {
      if(isService){
       try{sessionStorage.setItem('covie_service_schedule_pref',JSON.stringify({offer:locVarId,start}))}catch{/* Pick again at checkout when storage is disabled. */}
      }
      setJustAddedPrimary(true);
      setTimeout(() => setJustAddedPrimary(false), 1600);
    }
  };

  const handleVariantKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const availableIndices = orderedVariants.map((v, i) => (canInspect(v) ? i : -1)).filter(i => i >= 0);
    if (availableIndices.length <= 1) return;
    const curPos = availableIndices.indexOf(idx);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = availableIndices[(curPos + 1) % availableIndices.length];
      setSelectedVariantId(orderedVariants[nextIdx].id);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIdx = availableIndices[(curPos - 1 + availableIndices.length) % availableIndices.length];
      setSelectedVariantId(orderedVariants[prevIdx].id);
    }
  };

  const listingModeLabel = isService
    ? 'Dịch vụ theo gói'
    : isResale
      ? 'Đồ thanh lý chọn lọc'
      : 'Sản phẩm';

  const optionName = item.options?.length === 1 ? item.options[0].name.trim() : '';
  const variantGroupHeading = isService ? 'Chọn gói dịch vụ' : optionName ? `Chọn ${optionName.toLocaleLowerCase('vi')}` : 'Chọn phiên bản';

  return (
    <main
      id="main-content"
      className="mercur-container py-6"
    >
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-5 flex flex-wrap items-center gap-2 text-[13px] text-[#555C54]"
      >
        <Link
          href="/"
          className="hover:text-[#252824]"
        >
          Trang chủ
        </Link>
        <span>›</span>
        <Link
          href={
            isService
              ? '/categories?type=SERVICE'
              : isResale
                ? '/categories?listingKind=RESALE'
                : '/categories'
          }
          className="hover:text-[#252824]"
        >
          {isService ? 'Dịch vụ' : isResale ? 'Đồ thanh lý' : 'Sản phẩm'}
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">{item.name}</span>
      </nav>

      {/* Responsive Layout:
          - Mobile order: Gallery (order-1) -> Buybox (order-2) -> Description & Specs (order-3)
          - Desktop: 12-col aligned Gallery (7 cols) + Sticky Buybox (5 cols) */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        {/* 1. Studio Image Stage with Lightbox Zoom (Stackzero-adapted) */}
        <div className="order-1 min-w-0 lg:col-span-7">
          <RememberView id={item.id} />
          <ImageLightbox
            key={item.id}
            src={primaryImg}
            images={galleryImages}
            alt={item.name}
          />
          {!item.media?.some(m => m.url) && (
            <p className="mt-2 text-xs text-[#555C54]">Ảnh minh họa · Cửa hàng chưa đăng ảnh sản phẩm.</p>
          )}
        </div>
        {/* 2. Sticky Buybox Card (2nd on mobile right under image, sticky right col on desktop) */}
        <aside className="order-2 lg:sticky lg:top-[132px] lg:col-span-5 lg:row-span-2">
          <div className="rounded-[22px] border border-[#DEDAD1] bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                  isService
                    ? 'bg-[#E6F3EB] text-[#047857]'
                    : isResale
                      ? 'bg-[#FFF1CF] text-[#704800]'
                      : 'bg-[#F1EEE8] text-[#334155]'
                }`}
              >
                {listingModeLabel}
              </span>
              {sample && <><span aria-describedby="catalog-data-disclosure" data-testid="pdp-example-stock" className="rounded-md bg-[#F1EEE8] px-2 py-0.5 text-[11px] font-semibold text-[#555C54]">{exampleStock == null ? 'Không khả dụng' : `Có thể chọn: ${exampleStock}`}</span><CatalogDataInfo kind="stock" /></>}
              {!sample && selectedVariant?.offer && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    selectedVariant.offer.available
                      ? 'bg-[#E6F3EB] text-[#047857]'
                      : 'bg-[#FCEBE7] text-[#942F28]'
                  }`}
                >
                  {selectedVariant.offer.available && !isService && selectedVariant.offer.stockQuantity != null
                    ? `Còn ${selectedVariant.offer.stockQuantity} tại chi nhánh`
                    : selectedVariant.offer.available
                    ? isResale
                      ? 'Còn hàng'
                      : 'Sẵn sàng tại chi nhánh'
                    : 'Tạm hết hàng'}
                </span>
              )}
            </div>

            <h1 className="text-[24px] font-bold leading-tight tracking-[-0.025em] text-[#252824] sm:text-[26px]">
              {item.name}
            </h1>
            <p className="mt-1.5 text-[13px] text-[#555C54]">
              {item.merchant.name} · {item.resolvedLocation?.name || 'TP. Hồ Chí Minh'}
              {dist ? ` · ${dist}` : ''}
            </p>

            {/* Unified Rating Display (no fabricated 5.0 when 0 reviews) */}
            <div
              className="mt-3 flex items-center gap-1.5 text-[13px]"
              data-testid="pdp-rating"
            >
              {reviews.failure ? <span className="text-[#555C54]">Tạm thời chưa tải được đánh giá</span> : reviews.reviewCount > 0 ? (
                <>
                  <Star
                    className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]"
                    aria-hidden="true"
                  />
                  <span className="font-bold tabular-nums text-[#252824]">
                    {reviews.averageRating.toFixed(1)}/5
                  </span>
                  <a
                    href="#reviews"
                    className="text-[#555C54] underline decoration-[#D1D5DB] underline-offset-2 hover:text-[#252824]"
                  >
                    ({reviews.reviewCount} đánh giá)
                  </a>
                </>
              ) : sampleAverage !== null ? (
                <span className="inline-flex flex-wrap items-center gap-1.5" aria-describedby="catalog-data-disclosure">
                  <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                  <strong className="tabular-nums text-[#252824]">{sampleAverage}/5</strong>
                  <CatalogDataInfo kind="reviews" />
                </span>
              ) : (
                <span className="text-[#555C54]">Chưa có đánh giá từ người mua</span>
              )}
              {showExampleReviews && (
                <a href="#reviews" className="text-[#3C5744] underline decoration-[#BBC8BD] underline-offset-2">({exampleReviews.length} đánh giá)</a>
              )}
            </div>

            {/* Bold Dynamic Price */}
            <div
              className="mt-4 text-[26px] font-bold tabular-nums tracking-[-0.02em] text-[#252824]"
              data-testid="pdp-active-price"
            >
              {selectedPromotion ? (
                <>
                  <del className="mr-2 text-sm font-medium text-[#555C54]" aria-label={`Giá gốc ${formatVnd(selectedPromotion.original)}`}>{formatVnd(selectedPromotion.original)}</del>
                  <strong className="text-[#b51b25]" data-testid="pdp-promo-price">{formatVnd(selectedPromotion.discounted)}</strong>
                  <p className="mt-1 text-[13px] font-medium tracking-normal text-[#555C54]" data-testid="pdp-promo-terms">
                    Tiết kiệm {formatVnd(selectedPromotion.saving)} cho 1 sản phẩm · Ưu đãi tự động áp dụng khi thanh toán
                  </p>
                </>
              ) : formatVnd(activePrice)}
            </div>

            {/* Semantic Radiogroup Variant / Package Selector */}
            {orderedVariants.length > 0 && (
              <div className="mt-5">
                <div
                  id={variantGroupLabelId}
                  className="mb-2.5 text-[13px] font-semibold text-[#252824]"
                >
                  {variantGroupHeading}
                </div>
                <div
                  role="radiogroup"
                  aria-labelledby={variantGroupLabelId}
                  className="space-y-2"
                >
                  {orderedVariants.map((variant, idx) => {
                    const isSelected = variant.id === selectedVariant?.id;
                    const isAvail = canInspect(variant);
                    const showPopularBadge = orderedVariants.length > 1 && variant.defaultVariant;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={!isAvail}
                        onClick={() => setSelectedVariantId(variant.id)}
                        onKeyDown={e => handleVariantKeyDown(e, idx)}
                        data-testid={`variant-option-${idx}`}
                        className={`flex min-h-[52px] w-full items-center justify-between rounded-xl px-4 py-3.5 text-left transition-colors duration-150 ${
                          isSelected
                            ? 'border-2 border-[#047857] bg-[#E6F3EB]/60 font-semibold text-[#252824]'
                            : 'border border-[#DEDAD1] bg-white text-[#252824] hover:border-[#797F75]'
                        } ${!isAvail ? 'cursor-not-allowed border-dashed opacity-45' : ''}`}
                      >
                        <span className="flex items-center gap-2 text-[14px]">
                          <span>{variant.name}</span>
                          {showPopularBadge && (
                            <span className="rounded-full bg-[#E6F3EB] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                              Mặc định
                            </span>
                          )}
                        </span>
                        <span className="text-[14px] font-semibold tabular-nums">
                          {variant.offer?.price ? formatVnd(variant.offer.price.amount) : 'Hết hàng'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

{isService&&item.resolvedLocation?.id&&<div className="mt-5">
 <SlotPicker key={item.resolvedLocation.id} location={item.resolvedLocation.id} onChange={selectSlot}/>
 <p className="mt-2 text-xs text-stone-600">Chỗ chỉ được giữ khi đặt đơn thành công. Cửa hàng sẽ xác nhận lịch trên đơn.</p>
 </div>}
            {/* Resale Condition & Pickup Point Summary */}
            {isResale && (
              <div className="mt-4 space-y-2 rounded-xl border border-[#EED394] bg-[#FFF1CF]/70 p-3.5 text-[13px] text-[#252824]">
                <div className="flex items-center gap-2 font-semibold text-[#704800]">
                  <Tag
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Thông tin đồ thanh lý</span>
                </div>
                {item.description && (
                  <p className="text-[13px] leading-snug text-[#555C54]">Tình trạng: {item.description}</p>
                )}
                <div className="flex items-center gap-1.5 text-[12px] text-[#555C54]">
                  <MapPin
                    className="h-3.5 w-3.5 shrink-0 text-[#047857]"
                    aria-hidden="true"
                  />
                  <span>
                    Điểm nhận: {item.resolvedLocation?.name}
                    {item.resolvedLocation?.addressText ? ` · ${item.resolvedLocation.addressText}` : ''}
                  </span>
                </div>
              </div>
            )}

            {/* Stackzero-adapted QuantityInput (products/resale) + CoVie Emerald Primary CTA (5.48:1 AA) */}
            <div className="mt-5 flex items-center gap-3">
              {!isService && (
                <QuantityInput
                  key={selectedVariant?.id}
                  quantity={effectiveQuantity}
                  min={1}
                  max={maxQuantity}
                  disabled={sample ? maxQuantity < 1 : !selectedVariant?.offer?.available || isMutatingCart}
                  onChange={setQuantity}
                  itemLabel={item.name}
                />
              )}

              {sample ? (
                <div className="flex min-h-12 flex-1 flex-col justify-center rounded-xl bg-[#F1EEE8] px-4 py-2 text-[13px] text-[#555C54]" data-testid="pdp-example-total" aria-live="polite">
                  {activePrice != null && effectiveQuantity > 0 && <strong className="text-[#252824]">{selectedPromotion ? 'Tạm tính trước ưu đãi: ' : 'Tạm tính: '}{formatVnd(activePrice * effectiveQuantity)}</strong>}
                  <span>Chỉ xem trước</span>
                </div>
              ) : <button
                type="button"
                disabled={isMutatingCart || !selectedVariant?.offer?.available || (!isService && effectiveQuantity < 1) || (isService && required&&!start)}
                onClick={handleAddPrimary}
                data-testid="pdp-add-to-cart"
                className={`covie-btn-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold text-white transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-[#EBE9E3] disabled:text-[#62685F] ${
                  justAddedPrimary ? 'bg-[#065F46]' : 'bg-[#047857] hover:bg-[#065F46] active:bg-[#064E3B]'
                }`}
              >
                {justAddedPrimary ? (
                  <Check
                    className="h-4 w-4"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <ShoppingCart
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isMutatingCart
                    ? 'Đang thêm...'
                    : justAddedPrimary
                      ? isService
                        ? 'Đã thêm yêu cầu · Chờ cửa hàng xác nhận'
                        : 'Đã thêm vào giỏ'
                      : !selectedVariant?.offer?.available
                        ? 'Tạm hết hàng'
                        : isService
                          ? 'Thêm dịch vụ vào giỏ'
                          : 'Thêm vào giỏ'}
                </span>
              </button>}

              <button
                type="button"
                disabled={togglingFav}
                onClick={async () => {
                  setTogglingFav(true);
                  await toggleFavorite(item.id, item.name);
                  setTogglingFav(false);
                }}
                aria-label={favorited ? `Bỏ yêu thích ${item.name}` : `Lưu ${item.name} vào yêu thích`}
                aria-pressed={favorited}
                data-testid="pdp-favorite-btn"
                className={`inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition-colors duration-150 ${
                  favorited
                    ? 'border-[#F2B8B5] bg-[#FCEBE7] text-[#942F28]'
                    : 'border-[#DEDAD1] bg-white text-[#252824] hover:border-[#047857] hover:text-[#047857]'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${favorited ? 'fill-[#C62828] text-[#C62828]' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">{favorited ? 'Đã thích' : 'Yêu thích'}</span>
              </button>
            </div>

            {/* Reserved status/error feedback slot to prevent layout shift */}
            <div
              className="mt-2 min-h-[20px]"
              aria-live="polite"
            >
              {cartError && (
                <p
                  role="alert"
                  className="text-[13px] font-medium text-[#942F28]"
                >
                  {cartError}
                </p>
              )}
            </div>

            {/* Trust & Fulfillment Box */}
            <ChatStart
              topic="PRODUCT"
              subjectId={item.id}
            />
            <div className="mt-5 divide-y divide-[#F1F3F6] rounded-2xl border border-[#DEDAD1]">
              <Link
                href={`/sellers/${item.merchant.id}`}
                className="flex items-center justify-between px-4 py-3.5 transition-colors duration-150 hover:bg-[#FAF8F4]"
              >
                <div className="flex items-center gap-3">
                  <Store
                    className="h-5 w-5 text-[#555C54]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-[13px] font-semibold text-[#252824]">
                      Cung cấp bởi <span className="font-bold">{item.merchant.name}</span>
                    </div>
                    <div className="text-[12px] text-[#555C54]">Xem tất cả mục của cửa hàng</div>
                  </div>
                </div>
                <ChevronRight
                  className="h-4 w-4 text-[#555C54]"
                  aria-hidden="true"
                />
              </Link>

              <div className="flex items-center justify-between px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Clock
                    className="h-5 w-5 text-[#555C54]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#252824]">
                    <span>
                      {prepMinutes
                        ? isService
                          ? `Tiếp nhận trong ${prepMinutes} phút`
                          : `Chuẩn bị trong ${prepMinutes} phút`
                        : 'Phục vụ nhanh trong ngày'}
                    </span>
                    <span className="rounded-md bg-[#E6F3EB] px-2 py-0.5 text-[11px] font-bold text-[#047857]">
                      GẦN BẠN
                    </span>
                  </div>
                </div>
              </div>

              <Link
                href="/policies/returns"
                className="flex items-center justify-between px-4 py-3.5 transition-colors duration-150 hover:bg-[#FAF8F4]"
              >
                <div className="flex items-center gap-3">
                  <RotateCcw
                    className="h-5 w-5 text-[#555C54]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#252824]">
                    <span>Chính sách đổi trả &amp; bảo vệ</span>
                    <span className="rounded-md bg-[#E6F3EB] px-2 py-0.5 text-[11px] font-bold text-[#047857]">
                      MINH BẠCH
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="h-4 w-4 text-[#555C54]"
                  aria-hidden="true"
                />
              </Link>

              {compRate !== null &&
                item.merchant.reputation &&
                item.merchant.reputation.eligibleOrders > 0 && (
                  <div className="flex items-center gap-3 px-4 py-3.5 text-[13px] text-[#252824]">
                    <ShieldCheck
                      className="h-5 w-5 text-[#047857]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>
                      Tỷ lệ hoàn tất <strong>{compRate}%</strong> ({item.merchant.reputation.completedOrders}/
                      {item.merchant.reputation.eligibleOrders} đơn)
                    </span>
                  </div>
                )}
            </div>

            {/* Quick Merchant Contacts */}
            {item.merchant.contacts && item.merchant.contacts.length > 0 && (
              <div className="mt-4 rounded-2xl border border-[#DEDAD1] p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[13px] font-bold text-[#252824]">
                    Liên hệ nhanh cửa hàng ({item.merchant.contacts.length})
                  </span>
                  <Link
                    href={`/sellers/${item.merchant.id}`}
                    className="text-[12px] font-semibold text-[#252824] underline underline-offset-2"
                  >
                    Hồ sơ shop
                  </Link>
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.merchant.contacts.map(c => {
                    const isUrl = c.value?.startsWith('http');
                    const label =
                      c.type === 'ZALO_LINK' ? 'Zalo' : c.type === 'MESSENGER_LINK' ? 'Messenger' : c.value;
                    return isUrl ? (
                      <a
                        key={c.id}
                        href={c.value}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F1EEE8] px-3.5 py-1.5 text-[12px] font-semibold text-[#252824] transition-colors duration-150 hover:bg-[#E6F3EB] hover:text-[#047857]"
                      >
                        <MessageCircle
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </a>
                    ) : (
                      <a
                        key={c.id}
                        href={`tel:${(c.value || '').replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F1EEE8] px-3.5 py-1.5 text-[12px] font-semibold text-[#252824] transition-colors duration-150 hover:bg-[#E6F3EB] hover:text-[#047857]"
                      >
                        <Phone
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* 3. Description & Expandable Spec Accordions (3rd on mobile, under gallery on desktop) */}
        <div className="order-3 lg:col-span-7">
          <section>
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#252824]">Mô tả</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#555C54]">
              {item.description ||
                `${item.name} được cung cấp trực tiếp bởi ${item.merchant.name} tại khu vực ${
                  item.resolvedLocation?.name || 'TP. Hồ Chí Minh'
                }.`}
            </p>
            {descriptionFacts ? <CatalogDescriptionDetails facts={descriptionFacts} /> : (
              <p className="mt-2.5 text-[14px] leading-relaxed text-[#555C54]">
                Mọi đơn hàng và gói dịch vụ trên CoVie đều hiển thị rõ đơn giá, cửa hàng thực hiện và quyền bảo
                vệ người mua trước khi bạn xác nhận.
              </p>
            )}
          </section>

          <section className="mt-8 divide-y divide-[#E5E7EB] border-y border-[#DEDAD1]">
            <div>
              <button
                type="button"
                aria-expanded={openAccordion === 'specs'}
                onClick={() => setOpenAccordion(openAccordion === 'specs' ? '' : 'specs')}
                className="flex w-full items-center justify-between py-5 text-left"
              >
                <span className="text-[16px] font-bold text-[#252824]">Thông số &amp; chi tiết</span>
                {openAccordion === 'specs' ? (
                  <X
                    className="h-5 w-5 text-[#252824]"
                    aria-hidden="true"
                  />
                ) : (
                  <Plus
                    className="h-5 w-5 text-[#252824]"
                    aria-hidden="true"
                  />
                )}
              </button>
              {openAccordion === 'specs' && (
                <div className="pb-6">
                  <dl className="divide-y divide-[#DEDAD1] text-[14px]">
                    {[
                      ['Phân loại', isService ? 'Dịch vụ tận nơi' : 'Sản phẩm tiêu dùng'],
                      ['Hình thức cung cấp', listingModeLabel],
                      ['Đơn vị cung cấp', item.merchant.name],
                      ['Chi nhánh phục vụ', item.resolvedLocation?.name || 'Chi nhánh chính'],
                      ['Địa chỉ chi nhánh', item.resolvedLocation?.addressText || 'TP. Hồ Chí Minh'],
                      ...(dist ? [['Khoảng cách ước tính', dist]] : []),
                      ...(prepMinutes
                        ? [[isService ? 'Thời gian tiếp nhận' : 'Thời gian chuẩn bị', `${prepMinutes} phút`]]
                        : []),
                      [
                        isService ? 'Gói đang chọn' : 'Phiên bản đang chọn',
                        selectedVariant?.name || 'Tiêu chuẩn'
                      ]
                    ].map(([label, val]) => (
                      <div
                        key={label}
                        className="grid grid-cols-12 gap-4 py-3"
                      >
                        <dt className="col-span-5 font-semibold text-[#252824]">{label}</dt>
                        <dd className="col-span-7 text-[#555C54]">{val}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openAccordion === 'contact'}
                onClick={() => setOpenAccordion(openAccordion === 'contact' ? '' : 'contact')}
                className="flex w-full items-center justify-between py-5 text-left"
              >
                <span className="text-[16px] font-bold text-[#252824]">Kênh liên hệ trực tiếp cửa hàng</span>
                {openAccordion === 'contact' ? (
                  <X
                    className="h-5 w-5 text-[#252824]"
                    aria-hidden="true"
                  />
                ) : (
                  <Plus
                    className="h-5 w-5 text-[#252824]"
                    aria-hidden="true"
                  />
                )}
              </button>
              {openAccordion === 'contact' && (
                <div className="space-y-2.5 pb-6 text-[14px] text-[#555C54]">
                  {item.merchant.contacts && item.merchant.contacts.length > 0 ? (
                    item.merchant.contacts.map(c => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-xl bg-[#FAF8F4] px-4 py-3"
                      >
                        <span className="font-semibold text-[#252824]">
                          {c.type === 'ZALO_LINK'
                            ? 'Zalo'
                            : c.type === 'MESSENGER_LINK'
                              ? 'Messenger'
                              : 'Điện thoại'}
                        </span>
                        {c.value?.startsWith('http') ? (
                          <a
                            href={c.value}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-[#047857] hover:underline"
                          >
                            Mở liên kết →
                          </a>
                        ) : (
                          <span className="font-medium text-[#555C54]">{c.value}</span>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-[#555C54]">
                      Thông tin liên hệ được hiển thị trực tiếp sau khi xác nhận đơn.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openAccordion === 'policy'}
                onClick={() => setOpenAccordion(openAccordion === 'policy' ? '' : 'policy')}
                className="flex w-full items-center justify-between py-5 text-left"
              >
                <span className="text-[16px] font-bold text-[#252824]">Đổi trả &amp; bảo vệ người mua</span>
                {openAccordion === 'policy' ? (
                  <X
                    className="h-5 w-5 text-[#252824]"
                    aria-hidden="true"
                  />
                ) : (
                  <Plus
                    className="h-5 w-5 text-[#252824]"
                    aria-hidden="true"
                  />
                )}
              </button>
              {openAccordion === 'policy' && (
                <div className="space-y-2 pb-6 text-[14px] leading-relaxed text-[#555C54]">
                  <p>
                    Người mua được kiểm tra hàng khi giao nhận và gửi yêu cầu hỗ trợ nếu sản phẩm hoặc dịch vụ
                    không đúng mô tả.
                  </p>
                  <Link
                    href="/policies/returns"
                    className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
                  >
                    Xem chi tiết chính sách đổi trả →
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {pairs.length > 0 && (
        <section className="mt-14 border-t border-[#DEDAD1] pt-10">
          <h2 className="mb-5 text-2xl font-bold">Thường mua cùng</h2>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {pairs.map(r => (
              <EnterpriseProductCard
                key={r.id}
                item={r}
                rating={ratingsByItemId[r.id]}
              />
            ))}
          </div>
        </section>
      )}
      {/* Independent Same-Shop Suggestions (no misleading pre-checked co-purchase bundle) */}
      {sameShopItems.length > 0 && (
        <section
          className="mt-14 border-t border-[#DEDAD1] pt-10"
          data-testid="pdp-same-shop-section"
        >
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[#252824]">
              Sản phẩm khác của cửa hàng
            </h2>
            <Link
              href={`/sellers/${item.merchant.id}`}
              className="text-[14px] font-semibold text-[#047857] hover:underline"
            >
              Xem tất cả tại {item.merchant.name} →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {sameShopItems.map(rel => (
              <EnterpriseProductCard
                key={rel.id}
                item={rel}
                rating={ratingsByItemId[rel.id]}
              />
            ))}
          </div>
        </section>
      )}

      {/* Customer Reviews Section */}
      <section
        id="reviews"
        className="mt-16 scroll-mt-[158px] border-t border-[#DEDAD1] pt-12"
      >
        <h2 id="reviews-heading" className="text-[24px] font-bold tracking-[-0.025em] text-[#252824]">{reviews.reviewCount > 0 ? 'Đánh giá từ người mua' : 'Đánh giá'}</h2>

        {reviews.failure ? <CatalogReadRecovery failure={reviews.failure} title="Tạm thời chưa tải được đánh giá" /> : showExampleReviews ? (
          <div className="mt-4">
            <CatalogExampleReviews rows={exampleReviews} average={sampleAverage} />
          </div>
        ) : <>
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="text-[13px] font-semibold text-[#555C54]">Điểm trung bình</div>
            {reviews.reviewCount > 0 ? (
              <>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-[36px] font-bold tabular-nums tracking-[-0.02em] text-[#252824]">
                    {reviews.averageRating.toFixed(1)}
                  </span>
                  <span className="text-[15px] text-[#555C54]">/ 5</span>
                </div>
                <div
                  className="mt-1 flex items-center gap-1"
                  aria-hidden="true"
                >
                  {[1, 2, 3, 4, 5].map(n => (
                    <Star
                      key={n}
                      className={`h-4 w-4 ${
                        n <= Math.round(reviews.averageRating)
                          ? 'fill-[#F59E0B] text-[#F59E0B]'
                          : 'fill-[#E5E7EB] text-[#E5E7EB]'
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-2 text-[13px] text-[#555C54]">
                  Dựa trên {reviews.reviewCount} đánh giá thực tế trên CoVie.
                </p>
              </>
            ) : (
              <p className="mt-2 text-[15px] font-semibold text-[#555C54]">Chưa có đánh giá</p>
            )}
          </div>

          <div className="space-y-4 lg:col-span-8">
            {compRate !== null && item.merchant.reputation && item.merchant.reputation.eligibleOrders > 0 && (
              <div className="rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-5">
                <div className="flex items-center gap-2 text-[14px] font-bold text-[#252824]">
                  <Sparkles
                    className="h-4 w-4 text-[#047857]"
                    aria-hidden="true"
                  />
                  <span>Tổng quan uy tín cửa hàng</span>
                </div>
                <p className="mt-2 text-[14px] leading-relaxed text-[#555C54]">
                  {item.merchant.name} đạt tỷ lệ hoàn tất <strong>{compRate}%</strong> trên{' '}
                  {item.merchant.reputation.eligibleOrders} đơn hàng ghi nhận tại CoVie.
                </p>
              </div>
            )}

            {reviews.items.length > 0 ? (
              reviews.items.map(rev => (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-[#DEDAD1] bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="flex items-center gap-0.5"
                        aria-label={`${rev.rating} trên 5 sao`}
                      >
                        {[1, 2, 3, 4, 5].map(n => (
                          <Star
                            key={n}
                            aria-hidden="true"
                            className={`h-3.5 w-3.5 ${
                              n <= rev.rating
                                ? 'fill-[#F59E0B] text-[#F59E0B]'
                                : 'fill-[#E5E7EB] text-[#E5E7EB]'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[13px] font-bold text-[#252824]">
                        {rev.reviewer?.displayName || 'Người mua CoVie'}
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EB] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                          <CheckCircle2
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          Đã mua hàng
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] text-[#555C54]">
                      {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-[#555C54]">{rev.comment}</p>
                </div>
              ))
            ) : (
              <div className="rounded-2xl bg-[#FAF8F4] p-6 text-[14px] text-[#555C54]">
                Chưa có đánh giá nào cho mục này. Đánh giá chỉ được gửi từ các đơn hàng đã hoàn tất.
              </div>
            )}
          </div>
        </div>
        </>}
      </section>

      {/* Deduplicated Discovery Suggestions (never repeats items already shown in Same-Shop section) */}
      {otherDiscoverItems.length > 0 && (
        <section
          className="mt-16 border-t border-[#DEDAD1] pt-12"
          data-testid="pdp-other-discover-section"
        >
          <h2 className="mb-6 text-[24px] font-bold tracking-[-0.025em] text-[#252824]">
            Sản phẩm cùng danh mục
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {otherDiscoverItems.map(rel => (
              <EnterpriseProductCard
                key={rel.id}
                item={rel}
                rating={ratingsByItemId[rel.id]}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
