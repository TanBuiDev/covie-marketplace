'use client';

import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  Apple,
  ArrowRight,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  Loader2,
  LocateFixed,
  MapPin,
  Menu,
  PawPrint,
  RefreshCw,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Store,
  User
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Button } from '@/components/atoms/Button/Button';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ThemeToggleButton } from '@/components/brand/ThemeToggleButton';
import {InboxBell} from '@/components/pwa/inbox'
import { ChatIndicator } from '@/components/chat/chat-links';
import {
  CovieCategory,
  CovieLocationArea,
  formatDistance,
  formatVnd,
  getShortCategoryNavLabel,
  resolveCategoryVisual
} from '@/lib/covie-api';
import { COVIE_DISCOVERY_AREA_PRESETS, PUBLIC_BROWSE_RADIUS_METERS, NEARBY_RADIUS_METERS, isPublicBrowseScope } from '@/lib/covie-areas';
import { hitAvailabilityLabel, hitUrl, labels, searchHistory, type Hit } from '@/lib/nearby';

import { AccessibleDialog } from './AccessibleDialog';
import { useStorefront } from './StorefrontContext';

const SEARCH_PLACEHOLDERS = [
  'Tìm Rau củ theo mùa...',
  'Tìm Kệ gỗ thanh lý...',
  'Tìm Sửa khóa tận nơi...',
  'Tìm Mật ong địa phương...',
  'Tìm Vệ sinh nhà cửa...'
];

type MenuPhase = 'closed' | 'opening' | 'open' | 'closing';

interface EnterpriseHeaderProps {
  categories: CovieCategory[];
  locations: CovieLocationArea[];
}

function CategoryTileMedia({ slug, catalogType }: { slug: string; catalogType: CovieCategory['catalogType'] }) {
  const visual = resolveCategoryVisual(slug, catalogType);
  if (visual.type === 'photo') {
    return (
      <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F1EEE8] ring-1 ring-[#DEDAD1]/50">
        <img
          src={visual.src}
          alt=""
          aria-hidden="true"
          loading="eager"
          className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.025]"
        />
      </div>
    );
  }

  const Icon = visual.iconKey === 'pet' ? PawPrint : visual.iconKey === 'fruit' ? Apple : ShoppingBag;
  return (
    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#F1EEE8] px-4 text-center transition-colors duration-150 group-hover:bg-[#E6F3EB]">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#047857] shadow-[0_1px_2px_rgba(37,40,36,0.08)]">
        <Icon
          className="h-5 w-5"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>
      <span className="text-[12px] font-medium text-[#555C54]">{visual.subtitle}</span>
    </div>
  );
}

export function EnterpriseHeader({ categories }: EnterpriseHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const activeNeedNav = pathname === '/needs' ? 'page' : pathname.startsWith('/needs/') ? 'location' : undefined;
  const resaleRoute = useSearchParams().get('listingKind') === 'RESALE';
  const {
    user,
    isAdmin,
    myMerchants,
    totalCartItems,
    openCart,
    activeArea,
    selectedArea,
    selectAreaPreset,
    areaNotice,
    setAreaNotice
  } = useStorefront();

  // Live Vietnamese IME-safe Search Combobox state
  const [query, setQuery] = useState('');
  const owner = user?.id || user?.userId;
  const [history, setHistory] = useState<string[]>([]);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [isComposing, setIsComposing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Hit[]>([]);
  const [searchActiveIdx, setSearchActiveIdx] = useState(-1);
  const searchBoxRef = useRef<HTMLFormElement>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  // Two-phase Mega Menu state (persistent shell across A->B switches + 150ms fade-out before unmount)
  const [activeCatId, setActiveCatId] = useState<string | null>(null);
  const [menuPhase, setMenuPhase] = useState<MenuPhase>('closed');
  const [switchSeq, setSwitchSeq] = useState(0);
  const [openedFresh, setOpenedFresh] = useState(true);
  const [panelHeight, setPanelHeight] = useState<number | undefined>(undefined);
  const [hoveredNavKey, setHoveredNavKey] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpandedId, setMobileExpandedId] = useState<string | null>(null);
  const [areaDropdownOpen, setAreaDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isAtPageTop, setIsAtPageTop] = useState(true);

  const isHomeRoute = pathname === '/';

  const navRef = useRef<HTMLElement>(null);
  const navListRef = useRef<HTMLUListElement>(null);
  const navLabelRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const indicatorVisibleRef = useRef(false);
  const suppressFocusOpenRef = useRef(false);
  const panelContentRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openRafRef = useRef<number | null>(null);
  const areaTriggerRef = useRef<HTMLButtonElement>(null);
  const areaMenuRef = useRef<HTMLDivElement>(null);

  // Keep the six existing desktop slots and a dedicated technology entry, regardless of taxonomy order.
  const navCategories = useMemo(() => {
    const technology = categories.find((cat) => cat.slug === 'cong-nghe');
    const primary = categories.filter((cat) => cat !== technology).slice(0, 6);
    return technology ? [...primary, technology] : primary;
  }, [categories]);
  const activeCategory = useMemo(
    () => navCategories.find(c => c.id === activeCatId) || null,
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
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const openCategoryMenu = useCallback(
    (catId: string) => {
      clearMenuTimers();

      const isAlreadyOpen = menuPhase === 'open' || menuPhase === 'opening';
      const isReversingFromClose = menuPhase === 'closing';

      if (isAlreadyOpen) {
        if (activeCatId !== catId) {
          setOpenedFresh(false);
          setActiveCatId(catId);
          setSwitchSeq(s => s + 1);
        }
        setMenuPhase('open');
        return;
      }

      if (isReversingFromClose) {
        setOpenedFresh(false);
        setActiveCatId(catId);
        if (activeCatId !== catId) {
          setSwitchSeq(s => s + 1);
        }
        setMenuPhase('open');
        return;
      }

      setOpenedFresh(true);
      setActiveCatId(catId);
      setSwitchSeq(s => s + 1);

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
        if (immediate) setHoveredNavKey(null);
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
    leaveTimerRef.current = setTimeout(() => {
      leaveTimerRef.current = null;
      beginCloseMenu(false);
    }, 120);
  }, [beginCloseMenu]);

  // Live Vietnamese search preview with debounce, IME composition guard, and AbortController
  const runLiveSearch = useCallback(
    async (term: string) => {
      const trimmed = term.trim();
      if (trimmed.length < 2) {
        setSearchResults([]);
        setSearchError(null);
        setSearchLoading(false);
        return;
      }
      if (searchAbortRef.current) searchAbortRef.current.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearchLoading(true);
      setSearchError(null);
      try {
        const sp = new URLSearchParams({
          q: trimmed,
          lat: String(activeArea.lat),
          lng: String(activeArea.lng),
          radiusMeters: String(isPublicBrowseScope(activeArea) ? PUBLIC_BROWSE_RADIUS_METERS : NEARBY_RADIUS_METERS),
          limit: '3'
        });
        const res = await fetch(`/api/v1/catalog/nearby?${sp.toString()}`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as Hit[];
        if (!controller.signal.aborted) {
          const hits = data.filter(h => !h.suggestion);
          setSearchResults((hits.length ? hits : data).slice(0, 6));
          setSearchActiveIdx(-1);
          setSearchLoading(false);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setSearchError('Không thể kết nối máy chủ tìm kiếm. Vui lòng thử lại.');
        setSearchResults([]);
        setSearchLoading(false);
      }
    },
    [activeArea]
  );

  useEffect(() => {
    if (isComposing) return;
    if (!searchOpen || query.trim().length < 2) return;
    const t = setTimeout(() => {
      void runLiveSearch(query);
    }, 220);
    return () => {
      clearTimeout(t);
      searchAbortRef.current?.abort();
    };
  }, [query, isComposing, searchOpen, runLiveSearch]);

  // Measure panel content height smoothly when switching between category groups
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

  useEffect(() => () => clearMenuTimers(), [clearMenuTimers]);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = setInterval(() => {
      setPlaceholderIdx(i => (i + 1) % SEARCH_PLACEHOLDERS.length);
    }, 2800);
    return () => clearInterval(timer);
  }, []);

  // Close popovers & mega menu on Escape / outside click
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        if (areaDropdownOpen) {
          setAreaDropdownOpen(false);
          areaTriggerRef.current?.focus();
        }
        if (menuPhase !== 'closed') {
          e.preventDefault();
          const triggerToFocus = activeCatId ? triggerRefs.current[activeCatId] : null;
          setHoveredNavKey(null);
          beginCloseMenu(true);
          if (triggerToFocus) {
            suppressFocusOpenRef.current = true;
            triggerToFocus.focus();
            requestAnimationFrame(() => {
              suppressFocusOpenRef.current = false;
            });
          }
        } else if (hoveredNavKey) {
          setHoveredNavKey(null);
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
      if (searchOpen && searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [activeCatId, areaDropdownOpen, beginCloseMenu, hoveredNavKey, menuPhase, searchOpen]);

  const handleNavBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (navRef.current && nextTarget && navRef.current.contains(nextTarget)) {
      return;
    }
    setHoveredNavKey(null);
    if (menuPhase === 'open' || menuPhase === 'opening') {
      beginCloseMenu(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    if (query.trim()) searchHistory(owner, query);
    if (searchOpen && searchActiveIdx >= 0 && searchResults[searchActiveIdx]) {
      router.push(hitUrl(searchResults[searchActiveIdx]));
      return;
    }
    const trimmed = query.trim();
    const path = isPublicBrowseScope(activeArea) ? '/categories' : '/nearby';
    router.push(trimmed ? path + '?q=' + encodeURIComponent(trimmed) : path);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchOpen || searchResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSearchActiveIdx(i => (i + 1) % searchResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSearchActiveIdx(i => (i <= 0 ? searchResults.length - 1 : i - 1));
    }
  };

  const handleGeolocate = () => {
    setAreaDropdownOpen(false);
    router.push('/nearby?locate=1');
  };

  const isMenuMounted = menuPhase !== 'closed' && activeCategory !== null;
  const isMenuInteractive = menuPhase === 'open' || menuPhase === 'opening';
  const activeItems = useMemo(() => {
    if (!activeCategory) return [];
    return activeCategory.children && activeCategory.children.length > 0
      ? activeCategory.children
      : [activeCategory];
  }, [activeCategory]);

  const showLiveDropdown = searchOpen && (query.trim().length >= 2 || !query.trim());
  const isWorkspaceRoute = pathname?.startsWith('/seller') || pathname?.startsWith('/admin');

  const activeRouteNavKey = useMemo(() => {
    if (pathname === '/deals') return '__deals__';
    if (pathname === '/categories') return resaleRoute ? '__resale__' : '__all__';
    const matchedCat = navCategories.find(c => pathname === `/categories/${c.slug}`);
    return matchedCat ? matchedCat.id : null;
  }, [pathname, resaleRoute, navCategories]);

  // Synchronized sliding indicator target: hover/focus -> open mega menu group -> active route -> hidden
  const indicatorTargetKey =
    hoveredNavKey ?? (isMenuInteractive && activeCatId ? activeCatId : activeRouteNavKey);

  // Measure target label rect and update GPU transform (Mercur Enterprise translate + scaleX mechanism)
  const syncSlidingIndicator = useCallback(
    (forceInstant = false) => {
      const indicator = indicatorRef.current;
      const listEl = navListRef.current;
      if (!indicator || !listEl) return;

      if (!indicatorTargetKey) {
        indicatorVisibleRef.current = false;
        indicator.style.opacity = '0';
        indicator.dataset.activeKey = '';
        return;
      }

      const labelEl = navLabelRefs.current[indicatorTargetKey];
      if (!labelEl) {
        indicatorVisibleRef.current = false;
        indicator.style.opacity = '0';
        indicator.dataset.activeKey = '';
        return;
      }

      const listRect = listEl.getBoundingClientRect();
      const labelRect = labelEl.getBoundingClientRect();
      const x = Math.round((labelRect.left - listRect.left) * 100) / 100;
      const y = Math.round((listRect.height - 2) * 100) / 100;
      const w = Math.round(labelRect.width * 100) / 100;
      const transformVal = `translate(${x}px, ${y}px) scaleX(${w})`;

      const isFirstAppear = !indicatorVisibleRef.current || forceInstant || prefersReducedMotion();
      if (isFirstAppear) {
        indicator.dataset.instant = 'true';
        indicator.style.transform = transformVal;
        // Flush layout so first appearance fades in at the target label without sliding in from x=0
        void indicator.offsetWidth;
        delete indicator.dataset.instant;
      } else {
        indicator.style.transform = transformVal;
      }

      indicatorVisibleRef.current = true;
      indicator.style.opacity = '1';
      indicator.dataset.activeKey = indicatorTargetKey;
    },
    [indicatorTargetKey]
  );

  useLayoutEffect(() => {
    syncSlidingIndicator(false);
  }, [syncSlidingIndicator]);

  useEffect(() => {
    const onResize = () => syncSlidingIndicator(true);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [syncSlidingIndicator]);

  useEffect(() => {
    const syncScroll = () => {
      setIsScrolled(window.scrollY > 8);
      setIsAtPageTop(window.scrollY <= 0);
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    return () => window.removeEventListener('scroll', syncScroll);
  }, [pathname]);

  const hideBottomBorder =
    menuPhase !== 'closed' || (isHomeRoute && !isScrolled && !searchOpen && !areaDropdownOpen);

  return (
    <>
      {isHomeRoute && <div id="catalog-experience-notice" data-testid="catalog-experience-notice" aria-hidden={!isAtPageTop} className={`flex min-h-8 items-center border-b border-[#DEDAD1] bg-[#E6F3EB] px-3 py-1 text-center text-[12px] font-medium leading-4 text-[#284A39] md:h-8 md:justify-center ${isAtPageTop ? '' : 'invisible'}`}>
        <p>CoVie chưa hỗ trợ thanh toán trực tuyến. Bạn thanh toán trực tiếp với cửa hàng.</p>
      </div>}
      <div data-covie-toast-header="" className="sticky top-0 z-40 bg-[#FAF8F4]">
      <header
        data-seamless-home={hideBottomBorder ? 'true' : 'false'}
        className={`border-b bg-[#FAF8F4] transition-[border-color] duration-200 motion-reduce:transition-none ${
          hideBottomBorder ? 'border-transparent' : 'border-[#DEDAD1]'
        }`}
      >
        <div className="mercur-container flex min-h-[72px] flex-wrap items-center justify-between gap-x-2 gap-y-3 py-3 sm:gap-x-4 md:h-[72px] md:flex-nowrap md:py-0 lg:gap-x-8">
          {/* Left: Official CoVie Signature Flow BrandLogo */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              data-testid="mobile-menu-trigger"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8] lg:hidden"
            >
              <Menu
                className="h-5 w-5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
            <Link
              href="/"
              aria-label="CoVie — Trang chủ"
              className="flex h-11 shrink-0 items-center py-1 transition-opacity duration-150 hover:opacity-90"
              data-testid="header-logo"
            >
              {/* Reserve space for unread messages on signed-in phones. */}
              <span className={user ? 'inline-flex min-[440px]:hidden' : 'inline-flex min-[360px]:hidden'}>
                <BrandLogo
                  variant="symbol"
                  size="sm"
                  decorative
                  priority
                />
              </span>
              <span
                className={
                  user
                    ? 'hidden min-[440px]:inline-flex sm:hidden'
                    : 'hidden min-[360px]:inline-flex sm:hidden'
                }
              >
                <BrandLogo
                  variant="full"
                  width={122}
                  decorative
                  priority
                />
              </span>
              {/* Tablet (640-1023px, e.g. 768px): 138px Signature Flow full lockup */}
              <span className="hidden sm:inline-flex lg:hidden">
                <BrandLogo
                  variant="full"
                  width={138}
                  decorative
                  priority
                />
              </span>
              {/* Desktop (>=1024px): 158px Signature Flow full lockup */}
              <span className="hidden lg:inline-flex">
                <BrandLogo
                  variant="full"
                  size="md"
                  decorative
                  priority
                />
              </span>
            </Link>
          </div>

          {/* Center: Unified Pill Search Combobox (520px, 16px/24px text, Vietnamese IME + live preview) */}
          <form
            ref={searchBoxRef}
            onSubmit={handleSearchSubmit}
            className={pathname==='/nearby'?'hidden':'relative order-last w-full min-w-0 justify-center md:order-none md:flex md:flex-1 '+(isWorkspaceRoute?'hidden':'flex')}
            role="search"
          >
            <div className="relative w-full md:max-w-[520px]">
              <button
                type="submit"
                aria-label="Tìm kiếm"
                className="absolute left-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#555C54] transition-colors duration-150 hover:text-[#047857]"
              >
                <Search
                  className="h-[18px] w-[18px]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
              <input
                type="search"
                role="combobox"
                aria-expanded={showLiveDropdown}
                aria-controls="covie-search-listbox"
                aria-autocomplete="list"
                value={query}
                maxLength={120}
                onFocus={() => {
                  setSearchOpen(true);
                  setHistory(searchHistory(owner));
                }}
                onCompositionStart={() => setIsComposing(true)}
                onCompositionEnd={e => {
                  setIsComposing(false);
                  setQuery(e.currentTarget.value);
                }}
                onChange={e => {
                  setQuery(e.target.value);
                  setSearchResults([]);
                  setSearchActiveIdx(-1);
                  setSearchOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={SEARCH_PLACEHOLDERS[placeholderIdx]}
                aria-label="Tìm kiếm sản phẩm, dịch vụ và cửa hàng"
                data-testid="header-search-input"
                className="h-[44px] w-full rounded-full border border-[#DEDAD1] bg-[#F1EEE8] pl-11 pr-4 text-[16px] leading-6 text-[#252824] placeholder-[#555C54] transition-colors duration-150 focus:border-[#047857] focus:bg-white focus:outline-none"
              />

              {/* Live Vietnamese Search Preview Popover */}
              {showLiveDropdown && (
                <div
                  id="covie-search-listbox"
                  role="listbox"
                  data-testid="header-search-popover"
                  className="covie-popover-enter absolute left-0 right-0 top-[52px] z-50 max-h-[65vh] overflow-y-auto rounded-2xl border border-[#DEDAD1] bg-white shadow-xl"
                >
                  {!query.trim() ? (
                    <div className="space-y-2 p-4 text-sm">
                      <Link
                        href="/nearby"
                        className="block font-semibold text-emerald-800"
                        onClick={() => setSearchOpen(false)}
                      >
                        Khám phá bản đồ quanh bạn
                      </Link>
                      {history.length > 0 && (
                        <>
                          <div className="flex items-center justify-between">
                            Tìm gần đây
                            <Button
                              variant="text"
                              type="button"
                              onClick={() => setHistory(searchHistory(owner, ''))}
                            >
                              Xóa lịch sử
                            </Button>
                          </div>
                          {history.map(q => (
                            <Link
                              key={q}
                              className="block truncate py-1"
                              href={'/nearby?q=' + encodeURIComponent(q)}
                              onClick={() => {
                                setSearchOpen(false);
                                setQuery(q);
                              }}
                            >
                              {q}
                            </Link>
                          ))}
                        </>
                      )}
                    </div>
                  ) : searchLoading ? (
                    <div className="flex items-center gap-2.5 px-4 py-4 text-[14px] text-[#555C54]">
                      <Loader2
                        className="h-4 w-4 animate-spin text-[#047857]"
                        aria-hidden="true"
                      />
                      <span>{isPublicBrowseScope(activeArea) ? 'Đang tìm trong danh mục công khai TP.HCM...' : `Đang tìm quanh ${activeArea.shortLabel}...`}</span>
                    </div>
                  ) : searchError ? (
                    <div className="flex items-center justify-between gap-3 px-4 py-4 text-[13px] text-[#942F28]">
                      <span>{searchError}</span>
                      <button
                        type="button"
                        onClick={() => void runLiveSearch(query)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#FCEBE7] px-3 py-1 font-semibold text-[#942F28] hover:bg-[#F5D6CE]"
                      >
                        <RefreshCw
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Thử lại</span>
                      </button>
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="px-4 py-4 text-[14px] text-[#555C54]">
                      Không tìm thấy kết quả cho <strong className="text-[#252824]">“{query.trim()}”</strong>{' '}
                      {isPublicBrowseScope(activeArea) ? 'trong danh mục công khai TP.HCM.' : `quanh ${activeArea.shortLabel}.`}
                    </div>
                  ) : (
                    <div>
                      <div className="border-b border-[#DEDAD1] px-4 py-2 text-[12px] font-semibold text-[#555C54]">
                        {searchResults[0]?.suggestion
                          ? 'Có phải bạn muốn tìm?'
                          : isPublicBrowseScope(activeArea) ? 'Gợi ý công khai tại TP.HCM' : 'Gợi ý gần ' + activeArea.shortLabel}
                      </div>
                      <ul>
                        {searchResults.map((item, idx) => (
                          <li
                            key={item.id + item.branchId}
                            role="option"
                            aria-selected={idx === searchActiveIdx}
                          >
                            <Link
                              prefetch={false} href={hitUrl(item)}
                              onClick={() => {
                                searchHistory(owner, query);
                                setSearchOpen(false);
                              }}
                              className={`flex items-center gap-3 px-4 py-2.5 transition-colors duration-150 ${
                                idx === searchActiveIdx ? 'bg-[#E6F3EB]' : 'hover:bg-[#F1EEE8]'
                              }`}
                            >
                              {item.imageId ? (
                                <CatalogMediaImage
                                  src={'/api/v1/catalog/items/'+item.id+'/images/'+item.imageId}
                                  surface="thumbnail"
                                  alt=""
                                  aria-hidden="true"
                                  className="h-10 w-12 shrink-0 rounded-lg"
                                />
                              ) : (
                                <Search size={18} />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[14px] font-semibold text-[#252824]">
                                  {item.name}
                                </p>
                                <p className="truncate text-[12px] text-[#555C54]">
                                  {item.kind === 'SHOP' ? item.branch : item.merchant}
                                  {formatDistance(item.meters) ? ` · ${formatDistance(item.meters)}` : ''}
                                </p>
                              </div>
                              <span className="max-w-[116px] shrink-0 text-right text-[13px] font-bold tabular-nums text-[#252824]">
                                {hitAvailabilityLabel(item) ?? (item.price != null ? formatVnd(item.price) : labels[item.kind])}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="submit"
                        className="flex w-full items-center justify-center gap-1.5 border-t border-[#DEDAD1] bg-[#FAF8F4] px-4 py-2.5 text-[13px] font-semibold text-[#065F46] hover:bg-[#E6F3EB]"
                      >
                        <span>Xem toàn bộ kết quả cho “{query.trim()}”</span>
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>

          {/* Right: Utility & Role-Aware Actions (all >= 44px touch height) */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
            {user && <InboxBell key={"inbox-"+(user.id||user.userId)}/>}
            {user && <ChatIndicator key={"chat-"+(user.id||user.userId)} />}
            {myMerchants.length > 0 ? (
              <Link
                href="/seller"
                data-testid="header-seller-link"
                className="hidden h-11 items-center gap-1.5 rounded-full bg-[#E6F3EB] px-3 text-[13px] font-semibold text-[#065F46] transition-colors duration-150 hover:bg-[#D2EAD9] xl:inline-flex"
              >
                <Store
                  className="h-4 w-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Kênh người bán</span>
              </Link>
            ) : (
              <Link
                href="/partner"
                className="hidden h-11 items-center rounded-full px-3 text-[14px] font-medium text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8] xl:inline-flex"
              >
                Bán trên CoVie
              </Link>
            )}

            {isAdmin ? (
              <Link
                href="/admin"
                data-testid="header-admin-link"
                className="hidden h-11 items-center gap-1.5 rounded-full bg-[#252824] px-3 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#3A3F38] xl:inline-flex"
              >
                <Shield
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Quản trị</span>
              </Link>
            ) : (
              <Link
                href="/needs"
                data-testid="header-needs-link"
                aria-current={activeNeedNav}
                className={`hidden h-11 items-center rounded-full px-3 text-[14px] transition-colors duration-150 xl:inline-flex ${activeNeedNav ? 'relative bg-[var(--covie-accent-soft)] font-semibold text-[var(--covie-accent-soft-ink)] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--covie-accent-primary)] after:content-[""]' : 'font-medium text-[var(--covie-ink-primary)] hover:bg-[var(--covie-bg-subtle)]'}`}
              >
                Đăng nhu cầu
              </Link>
            )}

            <div className="mx-1 hidden h-5 w-px bg-[#DEDAD1] xl:block" />

            {/* Real Location Area Popover (updates active coordinates & distances across SSR/API) */}
            <div className="relative">
              <button
                ref={areaTriggerRef}
                type="button"
                onClick={() => setAreaDropdownOpen(v => !v)}
                aria-expanded={areaDropdownOpen}
                aria-haspopup="menu"
                aria-label="Chọn khu vực phục vụ"
                data-testid="header-area-btn"
                className="inline-flex h-10 min-w-[40px] items-center justify-center gap-1 rounded-full px-1.5 text-[14px] font-medium text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8] sm:h-11 sm:gap-1.5 sm:px-2.5"
              >
                <MapPin
                  className="h-[18px] w-[18px] text-[#047857]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="hidden max-w-[135px] truncate lg:inline">{selectedArea}</span>
                <ChevronDown
                  className="h-3.5 w-3.5 text-[#555C54]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
              {areaDropdownOpen && (
                <div
                  ref={areaMenuRef}
                  role="menu"
                  aria-label="Khu vực phục vụ"
                  className="covie-popover-enter absolute right-0 top-12 z-50 w-80 rounded-2xl border border-[#DEDAD1] bg-white p-2 shadow-xl"
                >
                  <div className="px-3 py-1.5 text-[12px] font-semibold text-[#555C54]">
                    Chọn khu vực khám phá
                  </div>
                  <p className="px-3 pb-2 text-xs text-[#555C54]">Mặc định xem danh mục công khai TP.HCM, không cần vị trí.</p>
                  <button
                    type="button"
                    onClick={handleGeolocate}
                    className="mb-1 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-[#065F46] transition-colors duration-150 hover:bg-[#E6F3EB]"
                  >
                    <LocateFixed
                      className="h-4 w-4 text-[#047857]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Dùng vị trí hiện tại của tôi</span>
                  </button>
                  <div className="my-1 h-px bg-[#DEDAD1]" />
                  {COVIE_DISCOVERY_AREA_PRESETS.map(preset => {
                    const isSelected = activeArea.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        data-testid={`area-option-${preset.id}`}
                        onClick={() => {
                          selectAreaPreset(preset.id);
                          setAreaDropdownOpen(false);
                          areaTriggerRef.current?.focus();
                        }}
                        className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-colors duration-150 ${
                          isSelected
                            ? 'bg-[#E6F3EB] font-semibold text-[#065F46]'
                            : 'text-[#252824] hover:bg-[#F1EEE8]'
                        }`}
                      >
                        <span>{preset.label}</span>
                        {isSelected && <span className="h-2 w-2 rounded-full bg-[#047857]" />}
                      </button>
                    );
                  })}
                  {areaNotice && (
                    <p className="mt-2 rounded-xl bg-[#FFF1CF] px-3 py-2 text-[12px] leading-snug text-[#704800]">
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
              data-testid="header-account-link"
              className="inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-full px-1.5 text-[14px] font-medium text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8] sm:h-11 sm:px-2.5"
            >
              <User
                className="h-[19px] w-[19px]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="hidden max-w-[120px] truncate lg:inline">
                {user ? user.displayName || user.email?.split('@')[0] || 'Tài khoản' : 'Đăng nhập'}
              </span>
            </Link>

            {/* Light/Dark Theme Switcher */}
            <div className={user ? 'hidden min-[360px]:contents' : 'contents'}>
              <ThemeToggleButton />
            </div>

            {/* Orders Shortcut */}
            <Link
              href="/orders"
              aria-label="Đơn hàng của tôi"
              title="Đơn hàng của tôi"
              className="hidden h-11 w-11 items-center justify-center rounded-full text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8] sm:inline-flex"
            >
              <ClipboardList
                className="h-[19px] w-[19px]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </Link>

            {/* Cart Drawer Trigger */}
            <button
              type="button"
              onClick={openCart}
              aria-label={totalCartItems > 0 ? `Mở giỏ hàng (${totalCartItems} món)` : 'Mở giỏ hàng'}
              data-testid="header-cart-button"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8] sm:h-11 sm:w-11"
            >
              <ShoppingCart
                className="h-[19px] w-[19px]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {totalCartItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#047857] px-1 text-[10px] font-bold text-white"
                >
                  {totalCartItems}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tier 2 Horizontal Category Navigation (hidden on Seller/Admin workspaces so each role gets a clean shell) */}
        {!isWorkspaceRoute && (
          <nav
            ref={navRef}
            aria-label="Danh mục chính"
            className="relative hidden bg-[#FAF8F4] lg:block"
            onMouseEnter={() => {
              if (leaveTimerRef.current) {
                clearTimeout(leaveTimerRef.current);
                leaveTimerRef.current = null;
              }
            }}
            onMouseLeave={() => {
              setHoveredNavKey(null);
              scheduleCloseMenu();
            }}
            onBlurCapture={handleNavBlurCapture}
          >
            <ul
              ref={navListRef}
              className="mercur-container relative flex h-[41px] items-center gap-6 xl:gap-7"
            >
              <li className="flex h-full items-center">
                <Link
                  prefetch={false} href="/categories"
                  data-testid="nav-cat-all"
                  aria-current={activeRouteNavKey === '__all__' ? 'page' : undefined}
                  onMouseEnter={() => {
                    setHoveredNavKey('__all__');
                    if (menuPhase === 'open' || menuPhase === 'opening') {
                      scheduleCloseMenu();
                    }
                  }}
                  onFocus={() => {
                    setHoveredNavKey('__all__');
                    if (menuPhase === 'open' || menuPhase === 'opening') {
                      beginCloseMenu(false);
                    }
                  }}
                  className={`relative flex h-full items-center whitespace-nowrap rounded-sm text-[14px] leading-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] ${
                    indicatorTargetKey === '__all__'
                      ? 'font-semibold text-[#065F46]'
                      : 'font-medium text-[#252824] hover:text-[#047857]'
                  }`}
                >
                  <span
                    ref={el => {
                      navLabelRefs.current['__all__'] = el;
                    }}
                    data-label="Tất cả"
                    className="covie-nav-label"
                  >
                    Tất cả
                  </span>
                </Link>
              </li>

              <li className="flex h-full shrink-0 items-center">
                <Link
                  prefetch={false} href="/deals"
                  data-testid="nav-cat-deals"
                  aria-current={activeRouteNavKey === '__deals__' ? 'page' : undefined}
                  onMouseEnter={() => {
                    setHoveredNavKey('__deals__');
                    if (menuPhase === 'open' || menuPhase === 'opening') {
                      scheduleCloseMenu();
                    }
                  }}
                  onFocus={() => {
                    setHoveredNavKey('__deals__');
                    if (menuPhase === 'open' || menuPhase === 'opening') {
                      beginCloseMenu(false);
                    }
                  }}
                  onClick={() => {
                    setHoveredNavKey(null);
                    beginCloseMenu(true);
                  }}
                  className={`relative flex h-full items-center whitespace-nowrap rounded-sm text-[14px] leading-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] ${
                    indicatorTargetKey === '__deals__'
                      ? 'font-semibold text-[#065F46]'
                      : 'font-medium text-[#252824] hover:text-[#047857]'
                  }`}
                >
                  <span
                    ref={el => {
                      navLabelRefs.current['__deals__'] = el;
                    }}
                    data-label="Ưu đãi"
                    className="covie-nav-label"
                  >
                    Ưu đãi
                  </span>
                </Link>
              </li>
              {navCategories.map(cat => {
                const shortLabel = getShortCategoryNavLabel(cat.slug, cat.name);
                const hasChildren = Boolean(cat.children && cat.children.length > 0);
                const isOpenForThis = isMenuInteractive && activeCatId === cat.id;
                const isHighlighted = indicatorTargetKey === cat.id;

                return (
                  <li
                    key={cat.id}
                    className="relative flex h-full items-center"
                    onMouseEnter={() => {
                      setHoveredNavKey(cat.id);
                      if (hasChildren) {
                        openCategoryMenu(cat.id);
                      } else if (menuPhase === 'open' || menuPhase === 'opening') {
                        scheduleCloseMenu();
                      }
                    }}
                  >
                    <Link
                      ref={el => {
                        triggerRefs.current[cat.id] = el;
                      }}
                      prefetch={false} href={`/categories/${cat.slug}`}
                      data-testid={`nav-cat-${cat.slug}`}
                      aria-current={activeRouteNavKey === cat.id ? 'page' : undefined}
                      aria-expanded={hasChildren ? isOpenForThis : undefined}
                      onClick={() => {
                        setHoveredNavKey(null);
                        beginCloseMenu(true);
                      }}
                      onFocus={() => {
                        if (suppressFocusOpenRef.current) return;
                        setHoveredNavKey(cat.id);
                        if (hasChildren) openCategoryMenu(cat.id);
                      }}
                      onKeyDown={e => {
                        if (e.key === 'ArrowDown' && hasChildren) {
                          e.preventDefault();
                          setHoveredNavKey(cat.id);
                          openCategoryMenu(cat.id);
                        }
                      }}
                      className={`relative flex h-full items-center whitespace-nowrap rounded-sm text-[14px] leading-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] ${
                        isHighlighted
                          ? 'font-semibold text-[#065F46]'
                          : 'font-medium text-[#252824] hover:text-[#047857]'
                      }`}
                    >
                      <span
                        ref={el => {
                          navLabelRefs.current[cat.id] = el;
                        }}
                        data-label={shortLabel}
                        className="covie-nav-label"
                      >
                        {shortLabel}
                      </span>
                    </Link>

                    {hasChildren && (
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={`Mở danh mục con ${shortLabel}`}
                        aria-expanded={isOpenForThis}
                        onClick={e => {
                          e.preventDefault();
                          if (isOpenForThis) {
                            setHoveredNavKey(null);
                            beginCloseMenu(false);
                          } else {
                            setHoveredNavKey(cat.id);
                            openCategoryMenu(cat.id);
                          }
                        }}
                        className={`ml-0.5 inline-flex h-7 w-5 items-center justify-center rounded text-[#555C54] transition-transform duration-150 hover:text-[#047857] ${
                          isOpenForThis ? 'rotate-180 text-[#047857]' : ''
                        }`}
                      >
                        <ChevronDown
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </li>
                );
              })}

              <li className="flex h-full items-center">
                <Link
                  prefetch={false} href="/categories?listingKind=RESALE"
                  data-testid="nav-cat-resale"
                  aria-current={activeRouteNavKey === '__resale__' ? 'page' : undefined}
                  onMouseEnter={() => {
                    setHoveredNavKey('__resale__');
                    if (menuPhase === 'open' || menuPhase === 'opening') {
                      scheduleCloseMenu();
                    }
                  }}
                  onFocus={() => {
                    setHoveredNavKey('__resale__');
                    if (menuPhase === 'open' || menuPhase === 'opening') {
                      beginCloseMenu(false);
                    }
                  }}
                  className={`relative flex h-full items-center whitespace-nowrap rounded-sm text-[14px] leading-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] ${
                    indicatorTargetKey === '__resale__'
                      ? 'font-semibold text-[#065F46]'
                      : 'font-medium text-[#252824] hover:text-[#047857]'
                  }`}
                >
                  <span
                    ref={el => {
                      navLabelRefs.current['__resale__'] = el;
                    }}
                    data-label="Đồ thanh lý"
                    className="covie-nav-label"
                  >
                    Đồ thanh lý
                  </span>
                </Link>
              </li>

              {/* Shared GPU-composited sliding underline indicator (Mercur Enterprise pattern) */}
              <span
                ref={indicatorRef}
                aria-hidden="true"
                data-testid="nav-sliding-indicator"
                className="covie-nav-indicator"
                style={{ opacity: 0 }}
              />
            </ul>

            {/* Persistent Two-Phase Mega Menu Shell */}
            {isMenuMounted && activeCategory && (
              <div
                data-testid="enterprise-mega-menu"
                data-state={menuPhase}
                data-active-slug={activeCategory.slug}
                aria-hidden={!isMenuInteractive}
                inert={!isMenuInteractive ? true : undefined}
                onMouseEnter={() => {
                  setHoveredNavKey(activeCategory.id);
                  if (menuPhase === 'closing') {
                    openCategoryMenu(activeCategory.id);
                  } else if (leaveTimerRef.current) {
                    clearTimeout(leaveTimerRef.current);
                    leaveTimerRef.current = null;
                  }
                }}
                className="covie-megamenu-panel absolute inset-x-0 top-full z-40 border-b border-[#DEDAD1]/60 bg-[#FAF8F4] shadow-[0_24px_48px_-12px_rgba(37,40,36,0.14)]"
              >
                <div
                  className="overflow-hidden transition-[height] duration-150 ease-out"
                  style={panelHeight !== undefined ? { height: `${panelHeight}px` } : undefined}
                >
                  <div
                    ref={panelContentRef}
                    className="mercur-container pb-8 pt-6"
                  >
                    <div
                      key={`${activeCategory.id}-${switchSeq}`}
                      className={openedFresh ? '' : 'covie-megamenu-content-swap'}
                    >
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <span
                          data-testid="megamenu-group-heading"
                          className="text-[15px] font-semibold leading-5 tracking-[-0.01em] text-[#252824]"
                        >
                          {activeCategory.name}
                        </span>
                        <Link
                          prefetch={false} href={`/categories/${activeCategory.slug}`}
                          onClick={() => beginCloseMenu(true)}
                          className="inline-flex items-center gap-1.5 text-[14px] font-semibold leading-5 text-[#047857] transition-colors duration-150 hover:text-[#065F46] hover:underline"
                        >
                          <span>Xem tất cả</span>
                          <ArrowRight
                            className="h-4 w-4"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </Link>
                      </div>

                      <div className={`grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 ${activeItems.length === 6 ? 'xl:grid-cols-6' : 'lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'}`}>
                        {activeItems.map((sub, idx) => (
                          <Link
                            key={sub.id}
                            prefetch={false} href={`/categories/${sub.slug}`}
                            onClick={() => beginCloseMenu(true)}
                            data-testid={`megamenu-card-${sub.slug}`}
                            style={
                              openedFresh ? { animationDelay: `${Math.min(idx * 30, 120)}ms` } : undefined
                            }
                            className={`group flex flex-col gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#047857] ${
                              openedFresh ? 'covie-megamenu-card' : ''
                            }`}
                          >
                            <CategoryTileMedia
                              slug={sub.slug}
                              catalogType={sub.catalogType}
                            />
                            <span className="line-clamp-2 text-[16px] font-semibold leading-[22px] tracking-[-0.01em] text-[#252824] transition-colors duration-150 group-hover:text-[#047857]">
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
        )}

        {/* Mega Menu Backdrop outside <nav> for deterministic close & mid-close reversal */}
        {!isWorkspaceRoute && isMenuMounted && activeCategory && (
          <div
            aria-hidden="true"
            data-testid="enterprise-mega-menu-backdrop"
            data-state={menuPhase}
            style={isHomeRoute && isAtPageTop ? { top: 145 } : undefined}
            onClick={() => beginCloseMenu(true)}
            className="covie-megamenu-backdrop fixed inset-x-0 bottom-0 top-[113px] z-30 bg-[rgb(28_30_26/24%)] backdrop-blur-[3px]"
          />
        )}
      </header>

      {/* Out-of-coverage or Geolocation notice bar */}
      {areaNotice && (
        <div
          role="status"
          className="border-b border-[#EED394] bg-[#FFF1CF]"
        >
          <div className="mercur-container flex items-center justify-between gap-3 py-2 text-[13px] text-[#704800]">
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
        <nav
          aria-label="Điều hướng di động"
          className="flex flex-col gap-1"
        >
          <Link className="block py-3 font-bold text-emerald-800" href="/nearby" onClick={()=>setMobileMenuOpen(false)}>Tìm kiếm và bản đồ quanh bạn</Link>
 <Link
            prefetch={false} href="/categories"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-semibold text-[#252824] hover:bg-[#F1EEE8]"
          >
            Tất cả sản phẩm &amp; dịch vụ
          </Link>

          <Link
            prefetch={false} href="/deals"
            data-testid="mobile-nav-deals"
            onClick={() => setMobileMenuOpen(false)}
            aria-current={activeRouteNavKey === '__deals__' ? 'page' : undefined}
            className={`flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-[#047857] ${
              activeRouteNavKey === '__deals__' ? 'bg-[#E6F3EB] text-[#065F46]' : 'text-[#252824] hover:bg-[#F1EEE8]'
            }`}
          >
            Ưu đãi
          </Link>

          {categories.map(cat => {
            const hasChildren = Boolean(cat.children && cat.children.length > 0);
            const isExpanded = mobileExpandedId === cat.id;
            const shortLabel = getShortCategoryNavLabel(cat.slug, cat.name);
            return (
              <div
                key={cat.id}
                className="rounded-xl"
              >
                <div className="flex items-center justify-between">
                  <Link
                    prefetch={false} href={`/categories/${cat.slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[44px] flex-1 items-center rounded-xl px-3 text-[15px] font-medium text-[#252824] hover:bg-[#F1EEE8]"
                  >
                    {cat.name}
                  </Link>
                  {hasChildren && (
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-label={`Mở danh mục con ${shortLabel}`}
                      data-testid={`mobile-accordion-${cat.slug}`}
                      onClick={() => setMobileExpandedId(prev => (prev === cat.id ? null : cat.id))}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#555C54] transition-colors duration-150 hover:bg-[#F1EEE8] hover:text-[#252824]"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180 text-[#047857]' : ''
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
                    className="ml-3 mt-1 space-y-0.5 border-l-2 border-[#86C9A5] pb-2 pl-3"
                  >
                    {cat.children!.map(sub => (
                      <Link
                        key={sub.id}
                        prefetch={false} href={`/categories/${sub.slug}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex min-h-[44px] items-center rounded-lg px-2.5 text-[14px] font-medium text-[#555C54] hover:bg-[#E6F3EB] hover:text-[#065F46]"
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
            prefetch={false} href="/categories?listingKind=RESALE"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-medium text-[#252824] hover:bg-[#F1EEE8]"
          >
            Đồ thanh lý chọn lọc
          </Link>

          <div className="my-3 h-px bg-[#DEDAD1]" />

          {myMerchants.length > 0 && (
            <Link
              href="/seller"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E6F3EB] px-3 text-[14px] font-semibold text-[#065F46]"
            >
              <Store
                className="h-4 w-4"
                aria-hidden="true"
              />
              <span>Kênh người bán ({myMerchants.length})</span>
            </Link>
          )}
          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#252824] px-3 text-[14px] font-semibold text-white"
            >
              <LayoutDashboard
                className="h-4 w-4"
                aria-hidden="true"
              />
              <span>Bảng điều khiển Quản trị</span>
            </Link>
          )}

          <Link
            href="/needs"
            onClick={() => setMobileMenuOpen(false)}
            data-testid="mobile-nav-needs"
            aria-current={activeNeedNav}
            className={`flex min-h-[44px] items-center rounded-xl px-3 text-[14px] ${activeNeedNav ? 'bg-[var(--covie-accent-soft)] font-semibold text-[var(--covie-accent-soft-ink)]' : 'font-medium text-[var(--covie-ink-secondary)] hover:bg-[var(--covie-bg-subtle)] hover:text-[var(--covie-ink-primary)]'}`}
          >
            Đăng nhu cầu tìm mua
          </Link>
          <Link
            href="/orders"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[14px] font-medium text-[#555C54] hover:bg-[#F1EEE8] hover:text-[#252824]"
          >
            Đơn hàng của tôi
          </Link>
          <Link
            href="/partner"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3 text-[14px] font-medium text-[#555C54] hover:bg-[#F1EEE8] hover:text-[#252824]"
          >
            Bán trên CoVie
          </Link>
          <Link href="/install" onClick={()=>setMobileMenuOpen(false)} className="flex min-h-11 items-center px-3 text-sm font-semibold text-emerald-700">Cài CoVie trên điện thoại</Link>
          <Link
            href={user ? '/account' : '/login'}
            onClick={() => setMobileMenuOpen(false)}
            className="covie-btn-primary mt-2 flex min-h-[44px] items-center justify-center rounded-full bg-[#047857] px-4 text-[14px] font-semibold text-white hover:bg-[#065F46] active:bg-[#064E3B]"
          >
            {user ? 'Tài khoản cá nhân' : 'Đăng nhập / Đăng ký'}
          </Link>
        </nav>
      </AccessibleDialog>
      </div>
    </>
  );
}
