'use client';

import React, { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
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
  X,
} from 'lucide-react';
import {
  clientApi,
  completionRatePercent,
  CovieCatalogItem,
  CovieItemDetail,
  CovieReview,
  formatDistance,
  formatVnd,
  ItemRatingSummary,
  resolveItemImage,
} from '@/lib/covie-api';
import { ImageLightbox } from '@/components/commerce/ImageLightbox';
import { QuantityInput } from '@/components/commerce/QuantityInput';
import { useStorefront } from './StorefrontContext';
import { EnterpriseProductCard } from './EnterpriseProductCard';

interface ProductDetailClientProps {
  item: CovieItemDetail;
  reviews: { items: CovieReview[]; averageRating: number; reviewCount: number };
  relatedItems: CovieCatalogItem[];
  ratingsByItemId: Record<string, ItemRatingSummary>;
  initialVariantId?: string;
}

export function ProductDetailClient({
  item,
  reviews,
  relatedItems,
  ratingsByItemId,
  initialVariantId,
}: ProductDetailClientProps) {
  const { addToCart, isMutatingCart, cartError, activeArea } = useStorefront();
  const variantGroupLabelId = useId();
  const [justAddedPrimary, setJustAddedPrimary] = useState(false);
  const [preferredDate, setPreferredDate] = useState('Ngày mai');
  const [preferredSlot, setPreferredSlot] = useState('09:00 – 11:00');

  const isService = item.type === 'SERVICE';
  const isResale = item.listingKind === 'RESALE';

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
      const matched = orderedVariants.find((v) => v.id === initialVariantId && v.offer?.available);
      if (matched) return matched;
    }
    return orderedVariants.find((v) => v.offer?.available) || orderedVariants[0] || null;
  }, [initialVariantId, orderedVariants]);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(initialVariant?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [openAccordion, setOpenAccordion] = useState<string>('specs');
  const [bundleSelectedIds, setBundleSelectedIds] = useState<string[]>(() => {
    const companion = relatedItems.find((r) => r.id !== item.id && r.type === item.type);
    const fallbackCompanion = relatedItems.find((r) => r.id !== item.id);
    const chosen = companion || fallbackCompanion;
    return chosen ? [item.id, chosen.id] : [item.id];
  });
  const [addingBundle, setAddingBundle] = useState(false);

  const selectedVariant = useMemo(
    () => orderedVariants.find((v) => v.id === selectedVariantId) || orderedVariants[0] || null,
    [orderedVariants, selectedVariantId]
  );

  const primaryImg = resolveItemImage(item);
  const galleryImages =
    item.media && item.media.length > 0 ? item.media.map((m) => m.url) : [primaryImg];
  const [activeImage, setActiveImage] = useState(galleryImages[0]);

  const activePrice = selectedVariant?.offer?.price?.amount ?? null;
  const prepMinutes = selectedVariant?.offer?.preparationTimeMinutes;
  const dist = formatDistance(item.resolvedLocation?.distanceMeters);
  const compRate = completionRatePercent(item.merchant.reputation?.completionRateBasisPoints);

  const companionItem =
    relatedItems.find((r) => r.id !== item.id && r.type === item.type) ||
    relatedItems.find((r) => r.id !== item.id) ||
    null;

  const bundleTotal = useMemo(() => {
    let sum = 0;
    if (bundleSelectedIds.includes(item.id) && activePrice) sum += activePrice;
    if (
      companionItem &&
      bundleSelectedIds.includes(companionItem.id) &&
      companionItem.priceFrom?.amount
    ) {
      sum += companionItem.priceFrom.amount;
    }
    return sum;
  }, [bundleSelectedIds, item.id, activePrice, companionItem]);

  const handleAddPrimary = async () => {
    const locVarId = selectedVariant?.offer?.locationVariantId;
    if (!locVarId) return;
    if (isService && typeof window !== 'undefined') {
      sessionStorage.setItem(
        'covie_service_schedule_pref',
        JSON.stringify({
          itemId: item.id,
          itemName: item.name,
          variantName: selectedVariant?.name,
          preferredDate,
          preferredSlot,
          area: activeArea.label,
        })
      );
    }
    const label = selectedVariant?.name ? `${item.name} (${selectedVariant.name})` : item.name;
    const ok = await addToCart(locVarId, isService ? 1 : quantity, label);
    if (ok) {
      setJustAddedPrimary(true);
      setTimeout(() => setJustAddedPrimary(false), 1600);
    }
  };

  const handleAddBundle = async () => {
    setAddingBundle(true);
    if (bundleSelectedIds.includes(item.id) && selectedVariant?.offer?.locationVariantId) {
      await addToCart(selectedVariant.offer.locationVariantId, 1, item.name);
    }
    if (companionItem && bundleSelectedIds.includes(companionItem.id)) {
      const res = await clientApi<CovieItemDetail>(
        `/catalog/items/${encodeURIComponent(companionItem.id)}?lat=10.8012&lng=106.7145`
      );
      const avail = (res.data?.variants || []).filter((v) => v.offer?.available);
      const lowest = avail
        .slice()
        .sort((a, b) => (a.offer?.price?.amount ?? Infinity) - (b.offer?.price?.amount ?? Infinity))[0];
      if (lowest?.offer?.locationVariantId) {
        await addToCart(lowest.offer.locationVariantId, 1, companionItem.name);
      }
    }
    setAddingBundle(false);
  };

  const toggleBundleItem = (id: string) => {
    setBundleSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleVariantKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const availableIndices = orderedVariants
      .map((v, i) => (v.offer?.available ? i : -1))
      .filter((i) => i >= 0);
    if (availableIndices.length <= 1) return;
    const curPos = availableIndices.indexOf(idx);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = availableIndices[(curPos + 1) % availableIndices.length];
      setSelectedVariantId(orderedVariants[nextIdx].id);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIdx =
        availableIndices[(curPos - 1 + availableIndices.length) % availableIndices.length];
      setSelectedVariantId(orderedVariants[prevIdx].id);
    }
  };

  const listingModeLabel = isService
    ? 'Dịch vụ theo gói'
    : isResale
    ? 'Đồ thanh lý chọn lọc'
    : 'Hàng mới / Chuẩn từ cửa hàng';

  const variantGroupHeading = isService ? 'Chọn gói dịch vụ' : 'Chọn phiên bản';

  return (
    <main id="main-content" className="mercur-container py-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]">
        <Link href="/" className="hover:text-[#111827]">
          Trang chủ
        </Link>
        <span>›</span>
        <Link
          href={isService ? '/categories?type=SERVICE' : isResale ? '/categories?listingKind=RESALE' : '/categories'}
          className="hover:text-[#111827]"
        >
          {isService ? 'Dịch vụ' : isResale ? 'Đồ thanh lý' : 'Sản phẩm'}
        </Link>
        <span>›</span>
        <span className="font-medium text-[#111827]">{item.name}</span>
      </nav>

      {/* Responsive Layout:
          - Mobile order: Gallery (order-1) -> Buybox (order-2) -> Description & Specs (order-3)
          - Desktop: 12-col aligned Gallery (7 cols) + Sticky Buybox (5 cols) */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        {/* 1. Studio Image Stage with Lightbox Zoom (Stackzero-adapted) */}
        <div className="order-1 lg:col-span-7">
          <ImageLightbox src={activeImage} alt={item.name} />
          {galleryImages.length > 1 && (
            <div className="mt-4 flex gap-3 overflow-x-auto no-scrollbar">
              {galleryImages.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => setActiveImage(src)}
                  aria-label={`Xem ảnh ${i + 1}`}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-opacity duration-150 ${
                    activeImage === src ? 'border-[#059669]' : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={src} alt="" aria-hidden="true" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Sticky Buybox Card (2nd on mobile right under image, sticky right col on desktop) */}
        <aside className="order-2 lg:sticky lg:top-[132px] lg:col-span-5 lg:row-span-2">
          <div className="rounded-[22px] border border-[#E2E8F0] bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                  isService
                    ? 'bg-[#ECFDF5] text-[#047857]'
                    : isResale
                    ? 'bg-[#FFFBEB] text-[#B45309]'
                    : 'bg-[#F1F5F9] text-[#334155]'
                }`}
              >
                {listingModeLabel}
              </span>
              {selectedVariant?.offer && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    selectedVariant.offer.available
                      ? 'bg-[#ECFDF5] text-[#047857]'
                      : 'bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {selectedVariant.offer.available
                    ? isResale
                      ? 'Còn hàng'
                      : 'Sẵn sàng tại chi nhánh'
                    : isResale
                    ? 'Đã bán'
                    : 'Tạm hết hàng'}
                </span>
              )}
            </div>

            <h1 className="text-[24px] font-bold leading-tight tracking-[-0.025em] text-[#111827] sm:text-[26px]">
              {item.name}
            </h1>
            <p className="mt-1.5 text-[13px] text-[#6B7280]">
              {item.merchant.name} · {item.resolvedLocation?.name || 'TP. Hồ Chí Minh'}
              {dist ? ` · ${dist}` : ''}
            </p>

            {/* Unified Rating Display (no fabricated 5.0 when 0 reviews) */}
            <div className="mt-3 flex items-center gap-1.5 text-[13px]" data-testid="pdp-rating">
              {reviews.reviewCount > 0 ? (
                <>
                  <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                  <span className="font-bold tabular-nums text-[#111827]">
                    {reviews.averageRating.toFixed(1)}/5
                  </span>
                  <a
                    href="#reviews"
                    className="text-[#4B5563] underline decoration-[#D1D5DB] underline-offset-2 hover:text-[#111827]"
                  >
                    ({reviews.reviewCount} đánh giá)
                  </a>
                </>
              ) : (
                <span className="text-[#6B7280]">Chưa có đánh giá</span>
              )}
            </div>

            {/* Bold Dynamic Price */}
            <div
              className="mt-4 text-[28px] font-extrabold tracking-[-0.03em] tabular-nums text-[#111827]"
              data-testid="pdp-active-price"
            >
              {formatVnd(activePrice)}
            </div>

            {/* Semantic Radiogroup Variant / Package Selector */}
            {orderedVariants.length > 0 && (
              <div className="mt-5">
                <div
                  id={variantGroupLabelId}
                  className="mb-2.5 text-[13px] font-semibold text-[#111827]"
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
                    const isAvail = Boolean(variant.offer?.available);
                    const showPopularBadge = orderedVariants.length > 1 && variant.defaultVariant;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={!isAvail}
                        onClick={() => setSelectedVariantId(variant.id)}
                        onKeyDown={(e) => handleVariantKeyDown(e, idx)}
                        data-testid={`variant-option-${idx}`}
                        className={`flex min-h-[52px] w-full items-center justify-between rounded-xl px-4 py-3.5 text-left transition-colors duration-150 ${
                          isSelected
                            ? 'border-2 border-[#059669] bg-[#ECFDF5]/60 font-semibold text-[#0F172A]'
                            : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#94A3B8]'
                        } ${!isAvail ? 'cursor-not-allowed border-dashed opacity-45' : ''}`}
                      >
                        <span className="flex items-center gap-2 text-[14px]">
                          <span>{variant.name}</span>
                          {showPopularBadge && (
                            <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                              Phổ biến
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

            {/* Service Preferred Date & Time Window Selector */}
            {isService && (
              <div className="mt-4 space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A]">
                  <CalendarClock className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                  <span>Khung giờ dự kiến tại {activeArea.shortLabel}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {['Hôm nay', 'Ngày mai', 'Cuối tuần'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPreferredDate(d)}
                      className={`h-9 rounded-lg text-[12px] font-semibold transition-colors ${
                        preferredDate === d
                          ? 'bg-[#047857] text-white'
                          : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#059669]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {['09:00 – 11:00', '11:00 – 13:00', '14:00 – 16:00', '16:00 – 18:00'].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setPreferredSlot(slot)}
                      className={`h-9 rounded-lg text-[12px] font-medium tabular-nums transition-colors ${
                        preferredSlot === slot
                          ? 'border-2 border-[#059669] bg-[#ECFDF5] font-semibold text-[#047857]'
                          : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#94A3B8]'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
                <p className="text-[12px] leading-snug text-[#475569]">
                  Chọn gói phù hợp và thêm vào giỏ. Địa chỉ phục vụ cùng thời gian hẹn sẽ được xác nhận trực tiếp cùng nhà cung cấp ở bước thanh toán.
                </p>
              </div>
            )}

            {/* Resale Condition & Pickup Point Summary */}
            {isResale && (
              <div className="mt-4 space-y-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/70 p-3.5 text-[13px] text-[#0F172A]">
                <div className="flex items-center gap-2 font-semibold text-[#B45309]">
                  <Tag className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Thông tin đồ thanh lý</span>
                </div>
                {item.description && (
                  <p className="text-[13px] leading-snug text-[#475569]">Tình trạng: {item.description}</p>
                )}
                <div className="flex items-center gap-1.5 text-[12px] text-[#475569]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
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
                  quantity={quantity}
                  min={1}
                  max={selectedVariant?.offer?.stockQuantity ?? 99}
                  disabled={!selectedVariant?.offer?.available || isMutatingCart}
                  onChange={setQuantity}
                  itemLabel={item.name}
                />
              )}

              <button
                type="button"
                disabled={isMutatingCart || !selectedVariant?.offer?.available}
                onClick={handleAddPrimary}
                data-testid="pdp-add-to-cart"
                className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold text-white transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                  justAddedPrimary
                    ? 'bg-[#059669]'
                    : 'bg-[#047857] hover:bg-[#065F46] active:bg-[#064E3B]'
                }`}
              >
                {justAddedPrimary ? (
                  <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <ShoppingCart className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  {isMutatingCart
                    ? 'Đang thêm...'
                    : justAddedPrimary
                    ? 'Đã thêm vào giỏ'
                    : !selectedVariant?.offer?.available
                    ? isResale
                      ? 'Món này đã bán'
                      : 'Tạm hết hàng'
                    : isService
                    ? 'Thêm gói vào giỏ'
                    : 'Thêm vào giỏ'}
                </span>
              </button>
            </div>

            {/* Reserved status/error feedback slot to prevent layout shift */}
            <div className="mt-2 min-h-[20px]" aria-live="polite">
              {cartError && (
                <p role="alert" className="text-[13px] font-medium text-red-700">
                  {cartError}
                </p>
              )}
            </div>

            {/* Trust & Fulfillment Box */}
            <div className="mt-5 divide-y divide-[#F1F3F6] rounded-2xl border border-[#E5E7EB]">
              <Link
                href={`/sellers/${item.merchant.id}`}
                className="flex items-center justify-between px-4 py-3.5 transition-colors duration-150 hover:bg-[#F8F9FB]"
              >
                <div className="flex items-center gap-3">
                  <Store className="h-5 w-5 text-[#374151]" strokeWidth={1.75} aria-hidden="true" />
                  <div>
                    <div className="text-[13px] font-semibold text-[#111827]">
                      Cung cấp bởi <span className="font-bold">{item.merchant.name}</span>
                    </div>
                    <div className="text-[12px] text-[#6B7280]">Xem tất cả mục của cửa hàng</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
              </Link>

              <div className="flex items-center justify-between px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Clock className="h-5 w-5 text-[#374151]" strokeWidth={1.75} aria-hidden="true" />
                  <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#111827]">
                    <span>
                      {prepMinutes
                        ? isService
                          ? `Tiếp nhận trong ${prepMinutes} phút`
                          : `Chuẩn bị trong ${prepMinutes} phút`
                        : 'Phục vụ nhanh trong ngày'}
                    </span>
                    <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#059669]">
                      GẦN BẠN
                    </span>
                  </div>
                </div>
              </div>

              <Link
                href="/policies/returns"
                className="flex items-center justify-between px-4 py-3.5 transition-colors duration-150 hover:bg-[#F8F9FB]"
              >
                <div className="flex items-center gap-3">
                  <RotateCcw className="h-5 w-5 text-[#374151]" strokeWidth={1.75} aria-hidden="true" />
                  <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#111827]">
                    <span>Chính sách đổi trả &amp; bảo vệ</span>
                    <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#059669]">
                      MINH BẠCH
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
              </Link>

              {compRate !== null && item.merchant.reputation && item.merchant.reputation.eligibleOrders > 0 && (
                <div className="flex items-center gap-3 px-4 py-3.5 text-[13px] text-[#111827]">
                  <ShieldCheck className="h-5 w-5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Tỷ lệ hoàn tất <strong>{compRate}%</strong> ({item.merchant.reputation.completedOrders}/
                    {item.merchant.reputation.eligibleOrders} đơn)
                  </span>
                </div>
              )}
            </div>

            {/* Quick Merchant Contacts */}
            {item.merchant.contacts && item.merchant.contacts.length > 0 && (
              <div className="mt-4 rounded-2xl border border-[#E5E7EB] p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[13px] font-bold text-[#111827]">
                    Liên hệ nhanh cửa hàng ({item.merchant.contacts.length})
                  </span>
                  <Link
                    href={`/sellers/${item.merchant.id}`}
                    className="text-[12px] font-semibold text-[#111827] underline underline-offset-2"
                  >
                    Hồ sơ shop
                  </Link>
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.merchant.contacts.map((c) => {
                    const isUrl = c.value.startsWith('http');
                    const label =
                      c.type === 'ZALO_LINK'
                        ? 'Zalo'
                        : c.type === 'MESSENGER_LINK'
                        ? 'Messenger'
                        : c.value;
                    return isUrl ? (
                      <a
                        key={c.id}
                        href={c.value}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F8] px-3.5 py-1.5 text-[12px] font-semibold text-[#111827] transition-colors duration-150 hover:bg-[#ECFDF5] hover:text-[#047857]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                      </a>
                    ) : (
                      <a
                        key={c.id}
                        href={`tel:${c.value.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F8] px-3.5 py-1.5 text-[12px] font-semibold text-[#111827] transition-colors duration-150 hover:bg-[#ECFDF5] hover:text-[#047857]"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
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
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#111827]">Mô tả</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#374151]">
              {item.description ||
                `${item.name} được cung cấp trực tiếp bởi ${item.merchant.name} tại khu vực ${
                  item.resolvedLocation?.name || 'TP. Hồ Chí Minh'
                }.`}
            </p>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#6B7280]">
              Mọi đơn hàng và gói dịch vụ trên CoVie đều hiển thị rõ đơn giá, cửa hàng thực hiện và quyền bảo vệ người mua trước khi bạn xác nhận.
            </p>
          </section>

          <section className="mt-8 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
            <div>
              <button
                type="button"
                aria-expanded={openAccordion === 'specs'}
                onClick={() => setOpenAccordion(openAccordion === 'specs' ? '' : 'specs')}
                className="flex w-full items-center justify-between py-5 text-left"
              >
                <span className="text-[16px] font-bold text-[#111827]">
                  Thông số &amp; chi tiết
                </span>
                {openAccordion === 'specs' ? (
                  <X className="h-5 w-5 text-[#111827]" aria-hidden="true" />
                ) : (
                  <Plus className="h-5 w-5 text-[#111827]" aria-hidden="true" />
                )}
              </button>
              {openAccordion === 'specs' && (
                <div className="pb-6">
                  <dl className="divide-y divide-[#F3F4F6] text-[14px]">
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
                      [isService ? 'Gói đang chọn' : 'Phiên bản đang chọn', selectedVariant?.name || 'Tiêu chuẩn'],
                    ].map(([label, val]) => (
                      <div key={label} className="grid grid-cols-12 gap-4 py-3">
                        <dt className="col-span-5 font-semibold text-[#111827]">{label}</dt>
                        <dd className="col-span-7 text-[#4B5563]">{val}</dd>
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
                <span className="text-[16px] font-bold text-[#111827]">
                  Kênh liên hệ trực tiếp cửa hàng
                </span>
                {openAccordion === 'contact' ? (
                  <X className="h-5 w-5 text-[#111827]" aria-hidden="true" />
                ) : (
                  <Plus className="h-5 w-5 text-[#111827]" aria-hidden="true" />
                )}
              </button>
              {openAccordion === 'contact' && (
                <div className="space-y-2.5 pb-6 text-[14px] text-[#374151]">
                  {item.merchant.contacts && item.merchant.contacts.length > 0 ? (
                    item.merchant.contacts.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-xl bg-[#F8F9FB] px-4 py-3"
                      >
                        <span className="font-semibold text-[#111827]">
                          {c.type === 'ZALO_LINK'
                            ? 'Zalo'
                            : c.type === 'MESSENGER_LINK'
                            ? 'Messenger'
                            : 'Điện thoại'}
                        </span>
                        {c.value.startsWith('http') ? (
                          <a
                            href={c.value}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-[#047857] hover:underline"
                          >
                            Mở liên kết →
                          </a>
                        ) : (
                          <span className="font-medium text-[#374151]">{c.value}</span>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-[#6B7280]">Thông tin liên hệ được hiển thị trực tiếp sau khi xác nhận đơn.</p>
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
                <span className="text-[16px] font-bold text-[#111827]">
                  Đổi trả &amp; bảo vệ người mua
                </span>
                {openAccordion === 'policy' ? (
                  <X className="h-5 w-5 text-[#111827]" aria-hidden="true" />
                ) : (
                  <Plus className="h-5 w-5 text-[#111827]" aria-hidden="true" />
                )}
              </button>
              {openAccordion === 'policy' && (
                <div className="space-y-2 pb-6 text-[14px] leading-relaxed text-[#4B5563]">
                  <p>
                    Người mua được kiểm tra hàng khi giao nhận và gửi yêu cầu hỗ trợ nếu sản phẩm hoặc dịch vụ không đúng mô tả.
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

      {/* Often Bought Together Bundle Box */}
      {companionItem && !isService && (
        <section className="mt-14">
          <h2 className="mb-5 text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
            Thường được mua cùng
          </h2>
          <div className="grid grid-cols-1 items-center gap-5 rounded-[22px] bg-[#F0F1F6] p-6 lg:grid-cols-12">
            <div className="flex flex-col items-center gap-4 sm:flex-row lg:col-span-8">
              <div className="relative flex w-full flex-col rounded-2xl bg-white p-4 shadow-xs">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={bundleSelectedIds.includes(item.id)}
                  onClick={() => toggleBundleItem(item.id)}
                  aria-label={`Chọn ${item.name}`}
                  className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-md border ${
                    bundleSelectedIds.includes(item.id)
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                >
                  {bundleSelectedIds.includes(item.id) && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
                <div className="mx-auto mb-3 h-36 w-full overflow-hidden rounded-xl bg-[#F8F9FB]">
                  <img src={primaryImg} alt="" aria-hidden="true" className="h-full w-full object-cover" />
                </div>
                <span className="text-[11px] font-medium text-[#6B7280]">Mục đang xem</span>
                <p className="mt-0.5 line-clamp-1 text-[14px] font-bold text-[#111827]">{item.name}</p>
                <p className="mt-1 text-[14px] font-extrabold tabular-nums text-[#111827]">
                  {formatVnd(activePrice)}
                </p>
              </div>

              <span className="text-[22px] font-light text-[#6B7280]" aria-hidden="true">
                +
              </span>

              <div className="relative flex w-full flex-col rounded-2xl bg-white p-4 shadow-xs">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={bundleSelectedIds.includes(companionItem.id)}
                  onClick={() => toggleBundleItem(companionItem.id)}
                  aria-label={`Chọn ${companionItem.name}`}
                  className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-md border ${
                    bundleSelectedIds.includes(companionItem.id)
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                >
                  {bundleSelectedIds.includes(companionItem.id) && (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <Link
                  href={`/products/${companionItem.id}`}
                  className="mx-auto mb-3 block h-36 w-full overflow-hidden rounded-xl bg-[#F8F9FB]"
                >
                  <img
                    src={resolveItemImage(companionItem)}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                  />
                </Link>
                <span className="text-[11px] font-medium text-[#6B7280]">{companionItem.merchant.name}</span>
                <Link
                  href={`/products/${companionItem.id}`}
                  className="mt-0.5 line-clamp-1 text-[14px] font-bold text-[#111827] hover:text-[#047857]"
                >
                  {companionItem.name}
                </Link>
                <p className="mt-1 text-[14px] font-extrabold tabular-nums text-[#111827]">
                  {formatVnd(companionItem.priceFrom?.amount)}
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-center lg:col-span-4 lg:pl-4">
              <span className="text-[13px] text-[#4B5563]">
                Tổng cho {bundleSelectedIds.length} món
              </span>
              <span className="mt-1 text-[26px] font-extrabold tracking-[-0.025em] tabular-nums text-[#111827]">
                {formatVnd(bundleTotal)}
              </span>
              <button
                type="button"
                disabled={addingBundle || bundleSelectedIds.length === 0}
                onClick={handleAddBundle}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F5A600] px-6 text-[14px] font-bold text-[#111827] transition-colors duration-150 hover:bg-[#E09600] disabled:opacity-50"
              >
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                <span>
                  {addingBundle
                    ? 'Đang thêm...'
                    : `Thêm ${bundleSelectedIds.length} món vào giỏ`}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Customer Reviews Section */}
      <section id="reviews" className="mt-16 border-t border-[#E5E7EB] pt-12">
        <h2 className="text-[24px] font-bold tracking-[-0.025em] text-[#111827]">
          Đánh giá khách hàng
        </h2>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="text-[13px] font-semibold text-[#6B7280]">Điểm trung bình</div>
            {reviews.reviewCount > 0 ? (
              <>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-[40px] font-extrabold tracking-tight tabular-nums text-[#111827]">
                    {reviews.averageRating.toFixed(1)}
                  </span>
                  <span className="text-[15px] text-[#6B7280]">/ 5</span>
                </div>
                <div className="mt-1 flex items-center gap-1" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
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
                <p className="mt-2 text-[13px] text-[#6B7280]">
                  Dựa trên {reviews.reviewCount} đánh giá thực tế trên CoVie.
                </p>
              </>
            ) : (
              <p className="mt-2 text-[15px] font-semibold text-[#4B5563]">Chưa có đánh giá</p>
            )}
          </div>

          <div className="space-y-4 lg:col-span-8">
            {compRate !== null && item.merchant.reputation && item.merchant.reputation.eligibleOrders > 0 && (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8F9FB] p-5">
                <div className="flex items-center gap-2 text-[14px] font-bold text-[#111827]">
                  <Sparkles className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                  <span>Tổng quan uy tín cửa hàng</span>
                </div>
                <p className="mt-2 text-[14px] leading-relaxed text-[#4B5563]">
                  {item.merchant.name} đạt tỷ lệ hoàn tất <strong>{compRate}%</strong> trên{' '}
                  {item.merchant.reputation.eligibleOrders} đơn hàng ghi nhận tại CoVie.
                </p>
              </div>
            )}

            {reviews.items.length > 0 ? (
              reviews.items.map((rev) => (
                <div key={rev.id} className="rounded-2xl border border-[#ECEEF2] bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5" aria-label={`${rev.rating} trên 5 sao`}>
                        {[1, 2, 3, 4, 5].map((n) => (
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
                      <span className="text-[13px] font-bold text-[#111827]">
                        {rev.reviewer?.displayName || 'Người mua CoVie'}
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#059669]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Đã mua hàng
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] text-[#6B7280]">
                      {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-[#374151]">{rev.comment}</p>
                </div>
              ))
            ) : (
              <div className="rounded-2xl bg-[#F8F9FB] p-6 text-[14px] text-[#6B7280]">
                Chưa có đánh giá nào cho mục này. Đánh giá chỉ được gửi từ các đơn hàng đã hoàn tất.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* You May Also Like */}
      {relatedItems.length > 1 && (
        <section className="mt-16 border-t border-[#E5E7EB] pt-12">
          <h2 className="mb-6 text-[24px] font-bold tracking-[-0.025em] text-[#111827]">
            Có thể bạn cũng thích
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {relatedItems
              .filter((r) => r.id !== item.id)
              .slice(0, 4)
              .map((rel) => (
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
