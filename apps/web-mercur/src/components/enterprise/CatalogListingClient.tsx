'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CovieCatalogItem,
  CovieCategory,
  formatVnd,
  ItemRatingSummary,
  resolveItemImage,
} from '@/lib/covie-api';
import { AccessibleDialog } from './AccessibleDialog';
import { EnterpriseProductCard } from './EnterpriseProductCard';
import { CatalogScopeReset } from './CatalogScopeReset';
import { useStorefront } from './StorefrontContext';
import { discoveryAreaLabel, isPublicBrowseScope } from '@/lib/covie-areas';

const SORT_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'RELEVANCE', label: 'Phù hợp nhất' },
  { key: 'DISTANCE', label: 'Gần tâm khu vực nhất' },
  { key: 'PRICE_ASC', label: 'Giá thấp đến cao' },
  { key: 'PRICE_DESC', label: 'Giá cao đến thấp' },
  { key: 'NEWEST', label: 'Mới nhất' },
];

interface CatalogListingClientProps {
  heading: string;
  breadcrumbLabel?: string;
  items: CovieCatalogItem[];
  nextCursor?: string | null;
  hasMore?: boolean;
  unavailable?: boolean;
  ratingsByItemId: Record<string, ItemRatingSummary>;
  categories: CovieCategory[];
  activeCategorySlug?: string;
  priceRangeError?: string;
  initialFilters: {
    q?: string;
    type?: string;
    listingKind?: string;
    sort?: string;
    minPrice?: string;
    maxPrice?: string;
    pickup?: boolean;
    openNow?: boolean;
  };
}

export function CatalogListingClient({
  heading,
  breadcrumbLabel,
  items,
  nextCursor,
  hasMore,
  unavailable,
  ratingsByItemId,
  categories,
  activeCategorySlug,
  priceRangeError,
  initialFilters,
}: CatalogListingClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeArea } = useStorefront();
  const publicScope = isPublicBrowseScope(activeArea);
  const popularScrollRef = useRef<HTMLDivElement>(null);
  const sortTriggerRef = useRef<HTMLButtonElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [drawerValidationError, setDrawerValidationError] = useState<string | null>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const [typeFilter, setTypeFilter] = useState(initialFilters.type || '');
  const [listingKindFilter, setListingKindFilter] = useState(initialFilters.listingKind || '');
  const [minPrice, setMinPrice] = useState(initialFilters.minPrice || '');
  const [maxPrice, setMaxPrice] = useState(initialFilters.maxPrice || '');
  const [pickupOnly, setPickupOnly] = useState(Boolean(initialFilters.pickup));
  const [openNowOnly, setOpenNowOnly] = useState(Boolean(initialFilters.openNow));

  const openFilterDrawer = () => {
    setTypeFilter(initialFilters.type || '');
    setListingKindFilter(initialFilters.listingKind || '');
    setMinPrice(initialFilters.minPrice || '');
    setMaxPrice(initialFilters.maxPrice || '');
    setPickupOnly(Boolean(initialFilters.pickup));
    setOpenNowOnly(Boolean(initialFilters.openNow));
    setDrawerValidationError(null);
    setFilterDrawerOpen(true);
  };

  const currentSort = initialFilters.sort || (initialFilters.q ? 'RELEVANCE' : publicScope ? 'NEWEST' : 'DISTANCE');
  const currentSortLabel =
    SORT_OPTIONS.find((s) => s.key === currentSort)?.label || 'Phù hợp nhất';
  const basePath = activeCategorySlug ? `/categories/${activeCategorySlug}` : '/categories';

  // Restore scroll position smoothly when returning via browser Back from PDP
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = `covie_scroll_${window.location.pathname}${window.location.search}`;
    const saved = sessionStorage.getItem(key);
    if (saved) {
      const y = Number(saved);
      sessionStorage.removeItem(key);
      if (Number.isFinite(y) && y > 0) {
        requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
      }
    }
  }, [basePath, searchParams]);

  // Compare Popular rail set vs active grid set by item ID (order-insensitive).
  // Omit the Popular rail whenever it would repeat the exact same item set as the grid (or for <= 1 item).
  const popularItems = useMemo(() => {
    if (items.length <= 1) return [];
    const ranked = items
      .slice()
      .sort((a, b) => {
        const ra = ratingsByItemId[a.id]?.reviewCount || 0;
        const rb = ratingsByItemId[b.id]?.reviewCount || 0;
        if (rb !== ra) return rb - ra;
        return (ratingsByItemId[b.id]?.averageRating || 0) - (ratingsByItemId[a.id]?.averageRating || 0);
      })
      .slice(0, 6);
    return ranked;
  }, [items, ratingsByItemId]);

  const showPopularRail = useMemo(() => {
    if (items.length === 0 || popularItems.length === 0) return false;
    const gridIds = new Set(items.map((i) => i.id));
    const popularIds = new Set(popularItems.map((i) => i.id));
    if (popularIds.size === gridIds.size) {
      let identical = true;
      for (const id of popularIds) {
        if (!gridIds.has(id)) {
          identical = false;
          break;
        }
      }
      if (identical) return false;
    }
    return popularIds.size < gridIds.size;
  }, [items, popularItems]);

  const updatePopularScroll = useCallback(() => {
    const el = popularScrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    if (!showPopularRail) return;
    updatePopularScroll();
    const el = popularScrollRef.current;
    if (!el) return;
    const onScroll = () => updatePopularScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updatePopularScroll);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updatePopularScroll());
      ro.observe(el);
    }
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updatePopularScroll);
      ro?.disconnect();
    };
  }, [showPopularRail, items.length, updatePopularScroll]);

  // Close sort dropdown on Escape or outside click, returning focus to trigger
  useEffect(() => {
    if (!sortOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSortOpen(false);
        sortTriggerRef.current?.focus();
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        sortMenuRef.current &&
        !sortMenuRef.current.contains(e.target as Node) &&
        sortTriggerRef.current &&
        !sortTriggerRef.current.contains(e.target as Node)
      ) {
        setSortOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [sortOpen]);

  const pushParams = useCallback(
    (overrides: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      next.delete('cursor');
      for (const [k, v] of Object.entries(overrides)) {
        if (v === null || v === undefined || v === '') {
          next.delete(k);
        } else {
          next.set(k, v);
        }
      }
      const qs = next.toString();
      router.push(qs ? `${basePath}?${qs}` : basePath);
    },
    [basePath, router, searchParams]
  );

  const applyDrawerFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerValidationError(null);

    const parsedMin = minPrice.trim() ? Number(minPrice) : null;
    const parsedMax = maxPrice.trim() ? Number(maxPrice) : null;

    if ((parsedMin != null && parsedMin < 0) || (parsedMax != null && parsedMax < 0)) {
      setDrawerValidationError('Giá lọc không được nhỏ hơn 0 ₫.');
      return;
    }
    if (parsedMin != null && parsedMax != null && parsedMin > parsedMax) {
      setDrawerValidationError('Giá tối thiểu phải nhỏ hơn hoặc bằng giá tối đa.');
      return;
    }

    pushParams({
      type: typeFilter || null,
      listingKind: listingKindFilter || null,
      minPrice: parsedMin != null ? String(parsedMin) : null,
      maxPrice: parsedMax != null ? String(parsedMax) : null,
      pickup: pickupOnly ? 'true' : null,
      openNow: openNowOnly ? 'true' : null,
    });
    setFilterDrawerOpen(false);
  };

  const paginatedHref = (cursor: string | null) => {
    const next = new URLSearchParams(searchParams.toString());
    if (cursor) next.set('cursor', cursor); else next.delete('cursor');
    return basePath + (next.size ? '?' + next.toString() : '');
  };

  const resetAllFilters = () => {
    setTypeFilter('');
    setListingKindFilter('');
    setMinPrice('');
    setMaxPrice('');
    setPickupOnly(false);
    setOpenNowOnly(false);
    setDrawerValidationError(null);
    router.push(basePath);
    setFilterDrawerOpen(false);
  };

  // Active filter chips for individual removal
  const activeChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; remove: () => void }> = [];
    if (initialFilters.q) {
      chips.push({
        id: 'q',
        label: `Từ khóa: “${initialFilters.q}”`,
        remove: () => pushParams({ q: null }),
      });
    }
    if (initialFilters.type) {
      chips.push({
        id: 'type',
        label: initialFilters.type === 'SERVICE' ? 'Loại: Dịch vụ' : 'Loại: Sản phẩm',
        remove: () => pushParams({ type: null }),
      });
    }
    if (initialFilters.listingKind) {
      chips.push({
        id: 'listingKind',
        label: initialFilters.listingKind === 'RESALE' ? 'Đồ thanh lý' : 'Hàng mới / Chuẩn',
        remove: () => pushParams({ listingKind: null }),
      });
    }
    if (initialFilters.minPrice || initialFilters.maxPrice) {
      const fromText = initialFilters.minPrice ? formatVnd(Number(initialFilters.minPrice)) : '0 ₫';
      const toText = initialFilters.maxPrice ? formatVnd(Number(initialFilters.maxPrice)) : 'Không giới hạn';
      chips.push({
        id: 'price',
        label: `Giá: ${fromText} – ${toText}`,
        remove: () => pushParams({ minPrice: null, maxPrice: null }),
      });
    }
    if (initialFilters.pickup) {
      chips.push({
        id: 'pickup',
        label: 'Tự đến lấy',
        remove: () => pushParams({ pickup: null }),
      });
    }
    if (initialFilters.openNow) {
      chips.push({
        id: 'openNow',
        label: 'Đang mở cửa',
        remove: () => pushParams({ openNow: null }),
      });
    }
    return chips;
  }, [initialFilters, pushParams]);

  const scrollPopular = (delta: number) => {
    const el = popularScrollRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: delta, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  return (
    <main id="main-content" className="mercur-container py-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-[13px] text-[#555C54]">
        <Link href="/" className="hover:text-[#252824]">
          Trang chủ
        </Link>
        <span>›</span>
        <Link href="/categories" className="hover:text-[#252824]">
          Danh mục
        </Link>
        {breadcrumbLabel && (
          <>
            <span>›</span>
            <span className="font-medium text-[#252824]">{breadcrumbLabel}</span>
          </>
        )}
      </nav>

      <h1 className="covie-type-page text-[#252824]">
        {heading}
      </h1>

      {initialFilters.q && (
        <p className="mt-1.5 text-[14px] text-[#555C54]">
          Kết quả tìm kiếm cho từ khóa <strong className="text-[#252824]">“{initialFilters.q}”</strong>
        </p>
      )}

      {priceRangeError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#EED394] bg-[#FFF1CF] px-4 py-3 text-[13px] font-medium text-amber-900"
        >
          {priceRangeError}
        </div>
      )}

      {/* Pastel-Tile "Popular in ..." Rail — hidden automatically when items.length < 5 to prevent duplication */}
      {showPopularRail && (
        <section className="mt-7" data-testid="plp-popular-rail">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#252824]">
              Phổ biến trong {heading}
            </h2>
            {(canScrollLeft || canScrollRight) && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canScrollLeft}
                  onClick={() => scrollPopular(-360)}
                  aria-label="Cuộn trái mục phổ biến"
                  data-testid="popular-rail-prev"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DEDAD1] bg-white text-[#555C54] transition-colors duration-150 hover:bg-[#F1EEE8] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!canScrollRight}
                  onClick={() => scrollPopular(360)}
                  aria-label="Cuộn phải mục phổ biến"
                  data-testid="popular-rail-next"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DEDAD1] bg-white text-[#555C54] transition-colors duration-150 hover:bg-[#F1EEE8] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={popularScrollRef}
            className="flex snap-x snap-proximity gap-4 overflow-x-auto pb-2 no-scrollbar"
          >
            {popularItems.map((item) => (
              <Link
                key={item.id}
                href={`/products/${item.id}`}
                className="group flex w-[200px] shrink-0 snap-start flex-col"
              >
                <div className="mb-2.5 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F1EEE8]">
                  <img
                    src={resolveItemImage(item)}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <span className="line-clamp-2 text-[14px] leading-5 font-semibold text-[#252824] transition-colors duration-150 group-hover:text-[#047857]">
                  {item.name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] px-4 py-3 text-[13px] text-[#555C54]" data-testid="plp-discovery-scope">
        <span>{publicScope ? 'Danh mục công khai TP.HCM · Không cần vị trí' : `Phạm vi khám phá: ${discoveryAreaLabel(activeArea)}`}</span>
        <CatalogScopeReset />
      </div>
      {/* Clean Pill Filter & Sort Toolbar */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openFilterDrawer}
            data-testid="plp-all-filters-btn"
            aria-expanded={filterDrawerOpen}
            className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition-colors duration-150 ${
              activeChips.length > 0
                ? 'border-[#047857] bg-[#047857] text-white'
                : 'border-[#DEDAD1] bg-white text-[#252824] hover:border-[#047857] hover:bg-[#E6F3EB]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Bộ lọc{activeChips.length > 0 ? ` (${activeChips.length})` : ''}</span>
          </button>

          <div className="relative">
            <button
              ref={sortTriggerRef}
              type="button"
              onClick={() => setSortOpen((v) => !v)}
              data-testid="plp-sort-btn"
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] transition-colors duration-150 hover:bg-[#FAF8F4]"
            >
              <span>Sắp xếp: {currentSortLabel}</span>
              <ChevronDown className="h-4 w-4 text-[#555C54]" aria-hidden="true" />
            </button>
            {sortOpen && (
              <div
                ref={sortMenuRef}
                role="listbox"
                aria-label="Sắp xếp kết quả"
                className="covie-popover-enter absolute left-0 top-12 z-30 w-52 rounded-2xl border border-[#DEDAD1] bg-white p-1.5 shadow-xl"
              >
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="option"
                    aria-selected={currentSort === opt.key}
                    onClick={() => {
                      setSortOpen(false);
                      pushParams({ sort: opt.key === 'RELEVANCE' ? null : opt.key });
                      sortTriggerRef.current?.focus();
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-colors duration-150 ${
                      currentSort === opt.key
                        ? 'bg-[#E6F3EB] font-semibold text-[#047857]'
                        : 'text-[#252824] hover:bg-[#F1EEE8]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => pushParams({ type: initialFilters.type === 'PRODUCT' ? null : 'PRODUCT' })}
            className={`hidden h-10 items-center rounded-full border px-4 text-[13px] font-medium transition-colors duration-150 sm:inline-flex ${
              initialFilters.type === 'PRODUCT'
                ? 'border-[#047857] bg-[#E6F3EB] text-[#047857]'
                : 'border-[#DEDAD1] bg-white text-[#555C54] hover:bg-[#FAF8F4]'
            }`}
          >
            Sản phẩm
          </button>
          <button
            type="button"
            onClick={() => pushParams({ type: initialFilters.type === 'SERVICE' ? null : 'SERVICE' })}
            className={`hidden h-10 items-center rounded-full border px-4 text-[13px] font-medium transition-colors duration-150 sm:inline-flex ${
              initialFilters.type === 'SERVICE'
                ? 'border-[#047857] bg-[#E6F3EB] text-[#047857]'
                : 'border-[#DEDAD1] bg-white text-[#555C54] hover:bg-[#FAF8F4]'
            }`}
          >
            Dịch vụ
          </button>
          <button
            type="button"
            onClick={() =>
              pushParams({ listingKind: initialFilters.listingKind === 'RESALE' ? null : 'RESALE' })
            }
            className={`hidden h-10 items-center rounded-full border px-4 text-[13px] font-medium transition-colors duration-150 sm:inline-flex ${
              initialFilters.listingKind === 'RESALE'
                ? 'border-[#047857] bg-[#E6F3EB] text-[#047857]'
                : 'border-[#DEDAD1] bg-white text-[#555C54] hover:bg-[#FAF8F4]'
            }`}
          >
            Đồ thanh lý
          </button>
        </div>

        {/* Mixed-catalog accurate result count ("kết quả") */}
        <span className="text-[13px] font-medium text-[#555C54]" data-testid="plp-result-count">
          Hiển thị {items.length} kết quả
        </span>
      </div>

      {/* Removable Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="plp-active-chips">
          {activeChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.remove}
              aria-label={`Bỏ bộ lọc ${chip.label}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#E6F3EB] px-3 text-[12px] font-semibold text-[#047857] transition-colors duration-150 hover:bg-[#D2EAD9]"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-[12px] font-semibold text-[#555C54] underline underline-offset-2 hover:text-[#252824]"
          >
            Xóa tất cả
          </button>
        </div>
      )}

      {/* 4-Column Product Grid */}
      {items.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => (
            <EnterpriseProductCard
              key={item.id}
              item={item}
              rating={ratingsByItemId[item.id]}
            />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-[22px] bg-[#F1EEE8]/65 px-6 py-16 text-center" data-testid="plp-empty-state">
          <h3 className="text-[20px] font-bold text-[#252824]">
            {unavailable ? 'Tạm thời chưa tải được danh mục' : activeChips.length > 0
              ? `Không có kết quả khớp bộ lọc trong ${heading}`
              : `Hiện chưa có mặt hàng mở bán trong ${heading}`}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-6 text-[#555C54]">
            {unavailable ? 'Hãy thử lại hoặc về trang đầu của danh mục.' : activeChips.length > 0
              ? 'Thử xóa bớt điều kiện giá hoặc loại sản phẩm để xem thêm lựa chọn.'
              : 'Danh mục này chưa có gian hàng mở bán trong khu vực hiện tại. Bạn có thể xem toàn bộ mặt hàng khả dụng.'}
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3">
            <CatalogScopeReset />
            {unavailable && <Link href={paginatedHref(null)} onClick={() => router.refresh()} className="font-semibold text-[#047857]">Thử lại từ trang đầu</Link>}
            {activeChips.length > 0 ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex h-11 items-center rounded-full bg-[#191A20] px-6 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#2F313B]"
              >
                Xóa bộ lọc
              </button>
            ) : (
              <Link
                href="/categories"
                className="inline-flex h-11 items-center rounded-full bg-[#191A20] px-6 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#2F313B]"
              >
                Xem tất cả mặt hàng
              </Link>
            )}
            <Link
              href="/needs"
              className="text-[13px] font-medium text-[#047857] underline-offset-4 hover:underline"
            >
              Hoặc đăng nhu cầu tìm mua để cửa hàng gần bạn báo giá
            </Link>
          </div>
        </div>
      )}

      {(nextCursor || searchParams.has('cursor')) && (
        <nav aria-label="Phân trang danh mục" className="mt-8 flex flex-wrap justify-center gap-3">
          {searchParams.has('cursor') && <Link data-testid="catalog-first-page" href={paginatedHref(null)} className="rounded-full border border-[#DEDAD1] px-5 py-3 font-semibold text-[#252824]">Về trang đầu</Link>}
          {nextCursor && <Link data-testid="catalog-next-page" href={paginatedHref(nextCursor)} className="rounded-full bg-[#047857] px-5 py-3 font-semibold text-white">Xem trang tiếp theo <ChevronRight className="inline h-4 w-4" aria-hidden="true" /></Link>}
        </nav>
      )}
      {hasMore && !nextCursor && <p className="mt-5 text-center text-[13px] text-[#555C54]">Chọn danh mục con để xem thêm mặt hàng trong từng nhóm.</p>}

      {/* Accessible Slide-over Filter Drawer */}
      <AccessibleDialog
        open={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
        title="Bộ lọc tìm kiếm"
        icon={<SlidersHorizontal className="h-5 w-5 text-[#252824]" aria-hidden="true" />}
        maxWidthClass="max-w-[390px]"
        testId="enterprise-filter-drawer"
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={resetAllFilters}
              className="flex h-11 flex-1 items-center justify-center rounded-full border border-[#797F75] bg-white text-[13px] font-semibold text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8]"
            >
              Đặt lại
            </button>
            <button
              type="submit"
              form="covie-filter-form"
              className="covie-btn-primary flex h-11 flex-1 items-center justify-center rounded-full bg-[#047857] text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B]"
            >
              Áp dụng
            </button>
          </div>
        }
      >
        <form id="covie-filter-form" onSubmit={applyDrawerFilters} className="space-y-6">
          {drawerValidationError && (
            <div
              role="alert"
              className="rounded-xl border border-[#ECC6BD] bg-[#FCEBE7] px-3.5 py-2.5 text-[13px] font-medium text-[#942F28]"
            >
              {drawerValidationError}
            </div>
          )}

          <div>
            <h3 className="mb-2.5 text-[13px] font-semibold text-[#555C54]">
              Loại hình
            </h3>
            <div className="flex flex-wrap gap-2">
              {[
                { value: '', label: 'Tất cả' },
                { value: 'PRODUCT', label: 'Sản phẩm' },
                { value: 'SERVICE', label: 'Dịch vụ' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTypeFilter(opt.value)}
                  className={`rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    typeFilter === opt.value
                      ? 'border-[#047857] bg-[#E6F3EB] font-semibold text-[#065F46]'
                      : 'border-[#DEDAD1] text-[#555C54] hover:bg-[#F1EEE8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 text-[13px] font-semibold text-[#555C54]">
              Tình trạng niêm yết
            </h3>
            <div className="flex flex-wrap gap-2">
              {[
                { value: '', label: 'Tất cả' },
                { value: 'STANDARD', label: 'Hàng mới / Chuẩn' },
                { value: 'RESALE', label: 'Đồ thanh lý' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setListingKindFilter(opt.value)}
                  className={`rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    listingKindFilter === opt.value
                      ? 'border-[#047857] bg-[#E6F3EB] font-semibold text-[#065F46]'
                      : 'border-[#DEDAD1] text-[#555C54] hover:bg-[#F1EEE8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 text-[13px] font-semibold text-[#555C54]">
              Khoảng giá (VND)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="filter-min-price" className="mb-1 block text-[12px] text-[#555C54]">
                  Từ (₫)
                </label>
                <input
                  id="filter-min-price"
                  type="number"
                  min={0}
                  step={10000}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="0"
                  className="h-10 w-full rounded-xl border border-[#797F75] px-3 text-[13px]"
                />
              </div>
              <div>
                <label htmlFor="filter-max-price" className="mb-1 block text-[12px] text-[#555C54]">
                  Đến (₫)
                </label>
                <input
                  id="filter-max-price"
                  type="number"
                  min={0}
                  step={10000}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="500000"
                  className="h-10 w-full rounded-xl border border-[#797F75] px-3 text-[13px]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#DEDAD1] px-4 py-3">
              <span className="text-[13px] font-medium text-[#252824]">Hỗ trợ tự đến lấy (Pickup)</span>
              <input
                type="checkbox"
                checked={pickupOnly}
                onChange={(e) => setPickupOnly(e.target.checked)}
                className="h-4 w-4 accent-[#047857]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#DEDAD1] px-4 py-3">
              <span className="text-[13px] font-medium text-[#252824]">Đang mở cửa lúc này</span>
              <input
                type="checkbox"
                checked={openNowOnly}
                onChange={(e) => setOpenNowOnly(e.target.checked)}
                className="h-4 w-4 accent-[#047857]"
              />
            </label>
          </div>

          <div>
            <h3 className="mb-2.5 text-[13px] font-semibold text-[#555C54]">
              Chuyển nhanh danh mục
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {categories.slice(0, 8).map((c) => (
                <Link
                  key={c.id}
                  href={`/categories/${c.slug}`}
                  onClick={() => setFilterDrawerOpen(false)}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors duration-150 ${
                    activeCategorySlug === c.slug
                      ? 'bg-[#047857] text-white'
                      : 'bg-[#F1EEE8] text-[#555C54] hover:bg-[#E5E7EB]'
                  }`}
                >
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
        </form>
      </AccessibleDialog>
    </main>
  );
}
