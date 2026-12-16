'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Apple,
  ArrowRight,
  ChevronDown,
  ClipboardList,
  LocateFixed,
  MapPin,
  Menu,
  PawPrint,
  Search,
  ShoppingBag,
  ShoppingCart,
  User,
} from 'lucide-react';
import {
  CovieCategory,
  CovieLocationArea,
  getShortCategoryNavLabel,
  resolveCategoryVisual,
} from '@/lib/covie-api';
import { AccessibleDialog } from './AccessibleDialog';
import { useStorefront } from './StorefrontContext';

const SEARCH_PLACEHOLDERS = [
  'Tìm Rau củ theo mùa...',
  'Tìm Kệ gỗ thanh lý...',
  'Tìm Sửa khóa tận nơi...',
  'Tìm Mật ong địa phương...',
  'Tìm Vệ sinh nhà cửa...',
];

type MenuPhase = 'closed' | 'opening' | 'open' | 'closing';

interface EnterpriseHeaderProps {
  categories: CovieCategory[];
  locations: CovieLocationArea[];
}

function CategoryTileMedia({
  slug,
  catalogType,
}: {
  slug: string;
  catalogType: 'PRODUCT' | 'SERVICE';
}) {
  const visual = resolveCategoryVisual(slug, catalogType);
  if (visual.type === 'photo') {
    return (
      <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#EDEFF3]">
        <img
          src={visual.src}
          alt=""
          aria-hidden="true"
          loading="eager"
          className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const Icon =
    visual.iconKey === 'pet' ? PawPrint : visual.iconKey === 'fruit' ? Apple : ShoppingBag;
  return (
    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#EDEFF3] px-4 text-center transition-colors duration-150 group-hover:bg-[#E4E7EE]">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#4F46E5] shadow-[0_1px_2px_rgba(25,26,32,0.06)]">
        <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <span className="text-[12px] font-medium text-[#545862]">{visual.subtitle}</span>
    </div>
  );
}

export function EnterpriseHeader({ categories, locations }: EnterpriseHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    user,
    totalCartItems,
    openCart,
    selectedArea,
    setSelectedArea,
    areaNotice,
    setAreaNotice,
  } = useStorefront();

  const [query, setQuery] = useState('');
  const [placeholderIdx, setPlaceholderIdx] = useState(0);

  // Two-phase Mega Menu state (persistent shell across A->B switches + 150ms fade-out before unmount)
  const [activeCatId, setActiveCatId] = useState<string | null>(null);
  const [menuPhase, setMenuPhase] = useState<MenuPhase>('closed');
  const [switchSeq, setSwitchSeq] = useState(0);
  const [openedFresh, setOpenedFresh] = useState(true);
  const [panelHeight, setPanelHeight] = useState<number | undefined>(undefined);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpandedId, setMobileExpandedId] = useState<string | null>(null);
  const [areaDropdownOpen, setAreaDropdownOpen] = useState(false);

  const navRef = useRef<HTMLElement>(null);
  const panelContentRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openRafRef = useRef<number | null>(null);
  const areaTriggerRef = useRef<HTMLButtonElement>(null);
  const areaMenuRef = useRef<HTMLDivElement>(null);

  const navCategories = useMemo(() => categories.slice(0, 6), [categories]);
  const activeCategory = useMemo(
    () => navCategories.find((c) => c.id === activeCatId) || null,
    [navCategories, activeCatId]
  );

  const clearMenuTimers = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (unmountTimerRef.current) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
    if (openRafRef.current !== null) {
      cancelAnimationFrame(openRafRef.current);
      openRafRef.current = null;
    }
  }, []);

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const openCategoryMenu = useCallback(
    (catId: string) => {
      clearMenuTimers();

      const isAlreadyOpen = menuPhase === 'open' || menuPhase === 'opening';
      const isReversingFromClose = menuPhase === 'closing';

      if (isAlreadyOpen) {
        if (activeCatId !== catId) {
          setOpenedFresh(false);
          setActiveCatId(catId);
          setSwitchSeq((s) => s + 1);
        }
        setMenuPhase('open');
        return;
      }

      if (isReversingFromClose) {
        // Reverse smoothly mid-close from current visual state without white flash
        setOpenedFresh(false);
        setActiveCatId(catId);
        if (activeCatId !== catId) {
          setSwitchSeq((s) => s + 1);
        }
        setMenuPhase('open');
        return;
      }

      // Opening fresh from closed: commit 'opening' clip-path inset(0 0 100% 0) then animate to 'open'
      setOpenedFresh(true);
      setActiveCatId(catId);
      setSwitchSeq((s) => s + 1);

      if (prefersReducedMotion()) {
        setMenuPhase('open');
        return;
      }

      setMenuPhase('opening');
      openRafRef.current = requestAnimationFrame(() => {
        openRafRef.current = requestAnimationFrame(() => {
          setMenuPhase('open');
          openRafRef.current = null;
        });
      });
    },
    [activeCatId, clearMenuTimers, menuPhase]
  );

  const beginCloseMenu = useCallback(
    (immediate = false) => {
      clearMenuTimers();
      if (menuPhase === 'closed') return;

      if (immediate || prefersReducedMotion()) {
        setMenuPhase('closed');
        setActiveCatId(null);
        setPanelHeight(undefined);
        return;
      }

      setMenuPhase('closing');
      unmountTimerRef.current = setTimeout(() => {
        setMenuPhase('closed');
        setActiveCatId(null);
        setPanelHeight(undefined);
        unmountTimerRef.current = null;
      }, 155);
    },
    [clearMenuTimers, menuPhase]
  );

  const scheduleCloseMenu = useCallback(() => {
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    // 120ms hover grace window (100-140ms) for diagonal pointer movement from nav to panel cards
    leaveTimerRef.current = setTimeout(() => {
      leaveTimerRef.current = null;
      beginCloseMenu(false);
    }, 120);
  }, [beginCloseMenu]);

  // Measure panel content height smoothly when switching between category groups with differing row counts
  useEffect(() => {
    if (menuPhase === 'closed') return;
    const contentEl = panelContentRef.current;
    if (!contentEl) return;

    const measure = () => {
      const h = contentEl.offsetHeight;
      if (h > 0) setPanelHeight(h);
    };
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(contentEl);
    return () => ro.disconnect();
  }, [menuPhase, activeCatId, switchSeq]);

  // Clean up timers on unmount
  useEffect(() => () => clearMenuTimers(), [clearMenuTimers]);

  // Rotate search placeholder smoothly unless reduced-motion is active
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % SEARCH_PLACEHOLDERS.length);
    }, 2800);
    return () => clearInterval(timer);
  }, []);

  // Close area dropdown or mega menu on Escape / outside click, restoring focus to active trigger
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (areaDropdownOpen) {
          setAreaDropdownOpen(false);
          areaTriggerRef.current?.focus();
        }
        if (menuPhase !== 'closed') {
          e.preventDefault();
          const triggerToFocus = activeCatId ? triggerRefs.current[activeCatId] : null;
          beginCloseMenu(true);
          triggerToFocus?.focus();
        }
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (
        areaDropdownOpen &&
        areaMenuRef.current &&
        !areaMenuRef.current.contains(e.target as Node) &&
        areaTriggerRef.current &&
        !areaTriggerRef.current.contains(e.target as Node)
      ) {
        setAreaDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [activeCatId, areaDropdownOpen, beginCloseMenu, menuPhase]);

  const handleNavBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (navRef.current && nextTarget && navRef.current.contains(nextTarget)) {
      return;
    }
    if (menuPhase === 'open' || menuPhase === 'opening') {
      beginCloseMenu(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/categories?q=${encodeURIComponent(trimmed)}` : '/categories');
  };

  const areaOptions = useMemo(() => {
    const names = locations.map((l) => l.name);
    const list = names.length ? Array.from(new Set(names)) : ['TP. Hồ Chí Minh', 'TP. Thủ Đức'];
    return [...list, 'Khu vực khác (chưa mở phủ sóng)'];
  }, [locations]);

  const handleGeolocate = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setAreaNotice('Trình duyệt không hỗ trợ định vị. Bạn có thể chọn khu vực thủ công.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        setSelectedArea('TP. Hồ Chí Minh');
        setAreaNotice(null);
        setAreaDropdownOpen(false);
      },
      () => {
        setAreaNotice('Bạn đã từ chối quyền định vị. Đang hiển thị theo khu vực đã chọn thủ công.');
      },
      { timeout: 6000 }
    );
  };

  const isMenuMounted = menuPhase !== 'closed' && activeCategory !== null;
  const isMenuInteractive = menuPhase === 'open' || menuPhase === 'opening';
  const activeItems = useMemo(() => {
    if (!activeCategory) return [];
    return activeCategory.children && activeCategory.children.length > 0
      ? activeCategory.children
      : [activeCategory];
  }, [activeCategory]);

  return (
    <div className="sticky top-0 z-40 bg-white">
      {/* Main White Header (unified Mercur row proportions: logo + 520px search + balanced utility cluster) */}
      <header className="border-b border-[#E3E5EA] bg-white">
        <div className="mercur-container flex h-[72px] items-center justify-between gap-4 lg:gap-8">
          {/* Left: Brand Logo */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              data-testid="mobile-menu-trigger"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#191A20] transition-colors duration-150 hover:bg-[#EDEFF3] lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <Link
              href="/"
              className="flex h-11 items-center gap-2.5 text-[#191A20] transition-opacity duration-150 hover:opacity-85"
              data-testid="header-logo"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3 4.5L11.2 12L3 19.5V4.5Z" fill="#191A20" />
                <path d="M21 4.5L12.8 12L21 19.5V4.5Z" fill="#191A20" />
                <circle cx="12" cy="12" r="2.2" fill="#4F46E5" />
              </svg>
              <span className="text-[22px] font-bold tracking-[-0.04em] text-[#191A20]">
                covie
              </span>
            </Link>
          </div>

          {/* Center: Unified Pill Search Input (520px max-width, 16px/24px text, >=44x44 submit button) */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden flex-1 justify-center md:flex"
            role="search"
          >
            <div className="relative w-full max-w-[520px]">
              <button
                type="submit"
                aria-label="Tìm kiếm"
                className="absolute left-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#545862] transition-colors duration-150 hover:text-[#191A20]"
              >
                <Search className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={SEARCH_PLACEHOLDERS[placeholderIdx]}
                aria-label="Tìm kiếm sản phẩm và dịch vụ"
                className="h-[44px] w-full rounded-full border border-transparent bg-[#EDEFF3] pl-11 pr-4 text-[16px] leading-6 text-[#191A20] placeholder-[#545862] transition-colors duration-150 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
            </div>
          </form>

          {/* Right: Utility Actions (consistent 44px touch height, strokeWidth 1.75) */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
            <Link
              href="/partner"
              className="hidden h-11 items-center rounded-full px-3 text-[14px] font-medium text-[#191A20] transition-colors duration-150 hover:bg-[#EDEFF3] xl:inline-flex"
            >
              Bán trên CoVie
            </Link>
            <Link
              href="/needs"
              className="hidden h-11 items-center rounded-full px-3 text-[14px] font-medium text-[#191A20] transition-colors duration-150 hover:bg-[#EDEFF3] xl:inline-flex"
            >
              Đăng nhu cầu
            </Link>

            <div className="mx-1 hidden h-5 w-px bg-[#E3E5EA] xl:block" />

            {/* Location Area Popover */}
            <div className="relative">
              <button
                ref={areaTriggerRef}
                type="button"
                onClick={() => setAreaDropdownOpen((v) => !v)}
                aria-expanded={areaDropdownOpen}
                aria-haspopup="menu"
                aria-label="Chọn khu vực phục vụ"
                data-testid="header-area-btn"
                className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full px-2.5 text-[14px] font-medium text-[#191A20] transition-colors duration-150 hover:bg-[#EDEFF3]"
              >
                <MapPin className="h-[18px] w-[18px] text-[#4F46E5]" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden max-w-[125px] truncate sm:inline">{selectedArea}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#545862]" strokeWidth={1.75} aria-hidden="true" />
              </button>
              {areaDropdownOpen && (
                <div
                  ref={areaMenuRef}
                  role="menu"
                  aria-label="Khu vực phục vụ"
                  className="covie-popover-enter absolute right-0 top-12 z-50 w-72 rounded-2xl border border-[#E3E5EA] bg-white p-2 shadow-xl"
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#545862]">
                    Khu vực phục vụ
                  </div>
                  <button
                    type="button"
                    onClick={handleGeolocate}
                    className="mb-1 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-[#4F46E5] transition-colors duration-150 hover:bg-[#EEF2FF]"
                  >
                    <LocateFixed className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Dùng vị trí hiện tại của tôi</span>
                  </button>
                  <div className="my-1 h-px bg-[#EDEFF3]" />
                  {areaOptions.map((area) => {
                    const isUnsupported = area.includes('chưa mở phủ sóng');
                    return (
                      <button
                        key={area}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selectedArea === area}
                        onClick={() => {
                          setSelectedArea(area);
                          setAreaNotice(
                            isUnsupported
                              ? 'Khu vực này hiện chưa có cửa hàng phủ sóng. Đang hiển thị gợi ý gần nhất tại TP. Hồ Chí Minh.'
                              : null
                          );
                          setAreaDropdownOpen(false);
                          areaTriggerRef.current?.focus();
                        }}
                        className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-colors duration-150 ${
                          selectedArea === area
                            ? 'bg-[#EEF2FF] text-[#4F46E5]'
                            : 'text-[#191A20] hover:bg-[#EDEFF3]'
                        }`}
                      >
                        <span>{area}</span>
                        {selectedArea === area && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#4F46E5]" />
                        )}
                      </button>
                    );
                  })}
                  {areaNotice && (
                    <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[12px] leading-snug text-amber-900">
                      {areaNotice}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Account / Sign in */}
            <Link
              href={user ? '/account' : '/login'}
              aria-label={user ? 'Tài khoản cá nhân' : 'Đăng nhập'}
              className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full px-2.5 text-[14px] font-medium text-[#191A20] transition-colors duration-150 hover:bg-[#EDEFF3]"
            >
              <User className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">
                {user ? user.displayName || user.email?.split('@')[0] || 'Tài khoản' : 'Đăng nhập'}
              </span>
            </Link>

            {/* Orders Shortcut */}
            <Link
              href="/orders"
              aria-label="Đơn hàng của tôi"
              title="Đơn hàng của tôi"
              className="hidden h-11 w-11 items-center justify-center rounded-full text-[#191A20] transition-colors duration-150 hover:bg-[#EDEFF3] sm:inline-flex"
            >
              <ClipboardList className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
            </Link>

            {/* Cart Drawer Trigger (>=44x44) */}
            <button
              type="button"
              onClick={openCart}
              aria-label={totalCartItems > 0 ? `Mở giỏ hàng (${totalCartItems} món)` : 'Mở giỏ hàng'}
              data-testid="header-cart-button"
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-[#191A20] transition-colors duration-150 hover:bg-[#EDEFF3]"
            >
              <ShoppingCart className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
              {totalCartItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#4F46E5] px-1 text-[10px] font-bold text-white"
                >
                  {totalCartItems}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="mercur-container pb-3 md:hidden">
          <form onSubmit={handleSearchSubmit} role="search">
            <div className="relative w-full">
              <button
                type="submit"
                aria-label="Tìm kiếm"
                className="absolute left-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#545862]"
              >
                <Search className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={SEARCH_PLACEHOLDERS[placeholderIdx]}
                aria-label="Tìm kiếm sản phẩm và dịch vụ"
                className="h-[44px] w-full rounded-full border border-transparent bg-[#EDEFF3] pl-11 pr-4 text-[16px] leading-6 text-[#191A20] placeholder-[#545862] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
            </div>
          </form>
        </div>

        {/* Tier 2 Horizontal Category Navigation (41px height matching Mercur, short labels, persistent two-phase Mega Menu) */}
        <nav
          ref={navRef}
          aria-label="Danh mục chính"
          className="relative hidden border-t border-[#E3E5EA]/70 bg-white lg:block"
          onMouseEnter={() => {
            if (leaveTimerRef.current) {
              clearTimeout(leaveTimerRef.current);
              leaveTimerRef.current = null;
            }
          }}
          onMouseLeave={scheduleCloseMenu}
          onBlurCapture={handleNavBlurCapture}
        >
          <div className="mercur-container flex h-[41px] items-center gap-6 xl:gap-7">
            <Link
              href="/categories"
              onMouseEnter={() => {
                if (menuPhase === 'open' || menuPhase === 'opening') {
                  scheduleCloseMenu();
                }
              }}
              className={`relative flex h-full items-center whitespace-nowrap text-[14px] leading-5 font-medium transition-colors duration-150 ${
                pathname === '/categories'
                  ? 'text-[#4F46E5] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#4F46E5]'
                  : 'text-[#191A20] hover:text-[#4F46E5]'
              }`}
            >
              Tất cả
            </Link>

            {navCategories.map((cat) => {
              const shortLabel = getShortCategoryNavLabel(cat.slug, cat.name);
              const hasChildren = Boolean(cat.children && cat.children.length > 0);
              const isOpenForThis = isMenuInteractive && activeCatId === cat.id;
              const isRouteActive = pathname === `/categories/${cat.slug}`;

              return (
                <div
                  key={cat.id}
                  className="relative flex h-full items-center"
                  onMouseEnter={() => {
                    if (hasChildren) {
                      openCategoryMenu(cat.id);
                    }
                  }}
                >
                  <Link
                    ref={(el) => {
                      triggerRefs.current[cat.id] = el;
                    }}
                    href={`/categories/${cat.slug}`}
                    data-testid={`nav-cat-${cat.slug}`}
                    aria-expanded={hasChildren ? isOpenForThis : undefined}
                    onClick={() => beginCloseMenu(true)}
                    onFocus={() => {
                      if (hasChildren) openCategoryMenu(cat.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown' && hasChildren) {
                        e.preventDefault();
                        openCategoryMenu(cat.id);
                      }
                    }}
                    className={`relative flex h-full items-center whitespace-nowrap text-[14px] leading-5 font-medium transition-colors duration-150 ${
                      isOpenForThis || isRouteActive
                        ? 'text-[#4F46E5] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#4F46E5]'
                        : 'text-[#191A20] hover:text-[#4F46E5]'
                    }`}
                  >
                    {shortLabel}
                  </Link>

                  {hasChildren && (
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={`Mở danh mục con ${shortLabel}`}
                      aria-expanded={isOpenForThis}
                      onClick={(e) => {
                        e.preventDefault();
                        if (isOpenForThis) {
                          beginCloseMenu(false);
                        } else {
                          openCategoryMenu(cat.id);
                        }
                      }}
                      className={`ml-0.5 inline-flex h-7 w-5 items-center justify-center rounded text-[#545862] transition-transform duration-150 hover:text-[#4F46E5] ${
                        isOpenForThis ? 'rotate-180 text-[#4F46E5]' : ''
                      }`}
                    >
                      <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}

            <Link
              href="/categories?listingKind=RESALE"
              onMouseEnter={() => {
                if (menuPhase === 'open' || menuPhase === 'opening') {
                  scheduleCloseMenu();
                }
              }}
              className="relative flex h-full items-center whitespace-nowrap text-[14px] leading-5 font-medium text-[#191A20] transition-colors duration-150 hover:text-[#4F46E5]"
            >
              Đồ thanh lý
            </Link>
          </div>

          {/* Persistent Two-Phase Mega Menu Shell (clip-path reveal 380ms -> solid white; opacity 150ms fade-out) */}
          {isMenuMounted && activeCategory && (
            <div
              data-testid="enterprise-mega-menu"
              data-state={menuPhase}
              data-active-slug={activeCategory.slug}
              aria-hidden={!isMenuInteractive}
              inert={!isMenuInteractive ? true : undefined}
              onMouseEnter={() => {
                if (menuPhase === 'closing') {
                  openCategoryMenu(activeCategory.id);
                } else if (leaveTimerRef.current) {
                  clearTimeout(leaveTimerRef.current);
                  leaveTimerRef.current = null;
                }
              }}
              className="covie-megamenu-panel absolute inset-x-0 top-full z-40 border-b border-[#E3E5EA] bg-white shadow-[0_18px_42px_rgba(25,26,32,0.09)]"
            >
              {/* Height-interpolated clip wrapper so switching groups with different row counts stays smooth */}
              <div
                className="overflow-hidden transition-[height] duration-150 ease-out"
                style={panelHeight !== undefined ? { height: `${panelHeight}px` } : undefined}
              >
                <div ref={panelContentRef} className="mercur-container pt-6 pb-8">
                  <div
                    key={`${activeCategory.id}-${switchSeq}`}
                    className={openedFresh ? '' : 'covie-megamenu-content-swap'}
                  >
                    <div className="mb-4 flex items-center justify-between gap-4">
                      <span
                        data-testid="megamenu-group-heading"
                        className="text-[15px] leading-5 font-semibold tracking-[-0.01em] text-[#191A20]"
                      >
                        {activeCategory.name}
                      </span>
                      <Link
                        href={`/categories/${activeCategory.slug}`}
                        onClick={() => beginCloseMenu(true)}
                        className="inline-flex items-center gap-1.5 text-[14px] leading-5 font-medium text-[#4F46E5] transition-colors duration-150 hover:text-[#4338CA] hover:underline"
                      >
                        <span>Xem tất cả</span>
                        <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </Link>
                    </div>

                    <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                      {activeItems.map((sub, idx) => (
                        <Link
                          key={sub.id}
                          href={`/categories/${sub.slug}`}
                          onClick={() => beginCloseMenu(true)}
                          data-testid={`megamenu-card-${sub.slug}`}
                          style={
                            openedFresh
                              ? { animationDelay: `${Math.min(idx * 30, 120)}ms` }
                              : undefined
                          }
                          className={`group flex flex-col gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4F46E5] ${
                            openedFresh ? 'covie-megamenu-card' : ''
                          }`}
                        >
                          <CategoryTileMedia slug={sub.slug} catalogType={sub.catalogType} />
                          <span className="line-clamp-2 text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[#191A20] transition-colors duration-150 group-hover:text-[#4F46E5]">
                            {sub.name}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </nav>

        {/* Mega Menu Backdrop placed OUTSIDE <nav> so leaving nav+panel onto hero always triggers nav.onMouseLeave deterministically */}
        {isMenuMounted && activeCategory && (
          <div
            aria-hidden="true"
            data-testid="enterprise-mega-menu-backdrop"
            data-state={menuPhase}
            onClick={() => beginCloseMenu(true)}
            className="covie-megamenu-backdrop fixed inset-x-0 bottom-0 top-[113px] z-30 bg-[#191A20]/18 backdrop-blur-[2px]"
          />
        )}
      </header>

      {/* Out-of-coverage or Geolocation notice bar if triggered */}
      {areaNotice && (
        <div role="status" className="border-b border-amber-200 bg-amber-50">
          <div className="mercur-container flex items-center justify-between gap-3 py-2 text-[13px] text-amber-900">
            <span>{areaNotice}</span>
            <button
              type="button"
              onClick={() => setAreaNotice(null)}
              className="text-[12px] font-semibold underline"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}

      {/* Accessible Mobile Navigation Drawer with Accordion Sub-categories */}
      <AccessibleDialog
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Danh mục CoVie"
        maxWidthClass="max-w-[340px]"
        testId="mobile-nav-drawer"
      >
        <nav aria-label="Điều hướng di động" className="flex flex-col gap-1">
          <Link
            href="/categories"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-semibold text-[#191A20] hover:bg-[#EDEFF3]"
          >
            Tất cả sản phẩm &amp; dịch vụ
          </Link>

          {navCategories.map((cat) => {
            const hasChildren = Boolean(cat.children && cat.children.length > 0);
            const isExpanded = mobileExpandedId === cat.id;
            const shortLabel = getShortCategoryNavLabel(cat.slug, cat.name);
            return (
              <div key={cat.id} className="rounded-xl">
                <div className="flex items-center justify-between">
                  <Link
                    href={`/categories/${cat.slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[44px] flex-1 items-center rounded-xl px-3 text-[15px] font-medium text-[#191A20] hover:bg-[#EDEFF3]"
                  >
                    {cat.name}
                  </Link>
                  {hasChildren && (
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-label={`Mở danh mục con ${shortLabel}`}
                      data-testid={`mobile-accordion-${cat.slug}`}
                      onClick={() => setMobileExpandedId((prev) => (prev === cat.id ? null : cat.id))}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#545862] transition-colors duration-150 hover:bg-[#EDEFF3] hover:text-[#191A20]"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180 text-[#4F46E5]' : ''
                        }`}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>

                {hasChildren && isExpanded && (
                  <div
                    data-testid={`mobile-accordion-panel-${cat.slug}`}
                    className="ml-3 mt-1 space-y-0.5 border-l-2 border-[#E3E5EA] pl-3 pb-2"
                  >
                    {cat.children!.map((sub) => (
                      <Link
                        key={sub.id}
                        href={`/categories/${sub.slug}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex min-h-[44px] items-center rounded-lg px-2.5 text-[14px] font-medium text-[#545862] hover:bg-[#EDEFF3] hover:text-[#191A20]"
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <Link
            href="/categories?listingKind=RESALE"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-medium text-[#191A20] hover:bg-[#EDEFF3]"
          >
            Đồ thanh lý chọn lọc
          </Link>

          <div className="my-3 h-px bg-[#E3E5EA]" />

          <Link
            href="/needs"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[14px] font-medium text-[#545862] hover:bg-[#EDEFF3] hover:text-[#191A20]"
          >
            Đăng nhu cầu tìm mua
          </Link>
          <Link
            href="/orders"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[14px] font-medium text-[#545862] hover:bg-[#EDEFF3] hover:text-[#191A20]"
          >
            Đơn hàng của tôi
          </Link>
          <Link
            href="/partner"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[14px] font-medium text-[#545862] hover:bg-[#EDEFF3] hover:text-[#191A20]"
          >
            Bán trên CoVie
          </Link>
          <Link
            href={user ? '/account' : '/login'}
            onClick={() => setMobileMenuOpen(false)}
            className="mt-2 flex min-h-[44px] items-center justify-center rounded-full bg-[#4F46E5] px-4 text-[14px] font-semibold text-white hover:bg-[#4338CA]"
          >
            {user ? 'Tài khoản cá nhân' : 'Đăng nhập / Đăng ký'}
          </Link>
        </nav>
      </AccessibleDialog>
    </div>
  );
}
