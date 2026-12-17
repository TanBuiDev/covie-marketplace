"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { components } from "@covie/api-client";
import {
  ArrowRight,
  Bell,
  CaretDown,
  MapPin,
  ShoppingBag,
  Storefront,
  User,
} from "@phosphor-icons/react";
import { useCartCount } from "@/features/cart/use-cart-count";
import { listPublicCategories } from "@/features/catalog/catalog-api";
import { LocationChooser } from "@/features/location/location-chooser";
import { useBrowseLocation } from "@/features/location/use-browse-location";
import { SearchInput } from "@/components/ui/input";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import styles from "./mercur-header.module.css";

type Category = components["schemas"]["CategorySummary"];

type NavItem = {
  href: string;
  label: string;
};

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { href: "/", label: "Trang chủ" },
  { href: "/search", label: "Khám phá" },
  { href: "/needs", label: "Cần mua" },
  { href: "/orders", label: "Đơn" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/search") {
    return (
      pathname.startsWith("/search") ||
      pathname.startsWith("/explore") ||
      pathname.startsWith("/items/") ||
      pathname.startsWith("/merchants/")
    );
  }
  return pathname.startsWith(href);
}

const SEARCH_FILTER_KEYS = [
  "type",
  "categoryId",
  "sort",
  "listingKind",
  "radiusMeters",
  "openNow",
  "minPrice",
  "maxPrice",
  "pickup",
  "canServe",
  "shipping",
] as const;

function HeaderSearchForm({
  query = "",
  filters = [],
}: {
  query?: string;
  filters?: Array<[string, string]>;
}) {
  const [draftQuery, setDraftQuery] = useState(query);

  useEffect(() => {
    const restoreQuery = () => setDraftQuery(query);
    restoreQuery();
    window.addEventListener("pageshow", restoreQuery);
    window.addEventListener("popstate", restoreQuery);
    return () => {
      window.removeEventListener("pageshow", restoreQuery);
      window.removeEventListener("popstate", restoreQuery);
    };
  }, [query]);

  return (
    <form className={styles.searchWrap} action="/search" role="search">
      <SearchInput
        name="q"
        aria-label="Tìm món đồ, dịch vụ"
        placeholder="Tìm sản phẩm, dịch vụ..."
        value={draftQuery}
        onChange={(event) => setDraftQuery(event.target.value)}
        clearable
        onClear={() => setDraftQuery("")}
        radius="sm"
        size="sm"
      />
      {filters.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </form>
  );
}

function HeaderSearch() {
  const params = useSearchParams();
  const pathname = usePathname();
  const filters: Array<[string, string]> =
    pathname === "/search"
      ? SEARCH_FILTER_KEYS.flatMap((name) => {
          const value = params?.get(name);
          return value ? [[name, value] as [string, string]] : [];
        })
      : [];
  return (
    <HeaderSearchForm
      query={pathname === "/search" ? params?.get("q") ?? "" : ""}
      filters={filters}
    />
  );
}

function CategoryNavbarBar() {
  const params = useSearchParams();
  const activeCategoryId = params?.get("categoryId") ?? "";
  const activeType = params?.get("type") ?? "";
  const activeListingKind = params?.get("listingKind") ?? "";
  const [rootCategories, setRootCategories] = useState<Category[]>([]);
  const [childrenCache, setChildrenCache] = useState<Record<string, Category[]>>({});
  const [hoveredCat, setHoveredCat] = useState<Category | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let mounted = true;
    void listPublicCategories()
      .then((list) => {
        if (!mounted || !Array.isArray(list)) return;
        const seen = new Set(["dịch vụ", "thanh lý", "tất cả"]);
        const deduped = [...list]
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .filter((cat) => {
            const key = (cat.name ?? "").trim().toLocaleLowerCase("vi-VN");
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        setRootCategories(deduped.slice(0, 5));
      })
      .catch(() => {
        // Silent fallback when API is offline or mocked in unit tests
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleEnterCategory = (cat: Category) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setHoveredCat(cat);
    const id = cat.id;
    if (id && !childrenCache[id]) {
      void listPublicCategories(id)
        .then((children) => {
          if (Array.isArray(children)) {
            setChildrenCache((prev) => ({ ...prev, [id]: children }));
          }
        })
        .catch(() => {
          // ignore
        });
    }
  };

  const handleLeaveArea = () => {
    closeTimerRef.current = setTimeout(() => {
      setHoveredCat(null);
    }, 140);
  };

  const handleEnterMega = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  };

  const hoveredChildren = useMemo(() => {
    if (!hoveredCat?.id) return [];
    return childrenCache[hoveredCat.id] ?? [];
  }, [hoveredCat, childrenCache]);

  return (
    <div
      className={styles.navbar}
      data-testid="navbar"
      onMouseLeave={handleLeaveArea}
    >
      <nav className={styles.categoryNav} aria-label="Danh mục sản phẩm">
        <Link
          href="/search"
          className={`${styles.categoryLink} ${
            !activeCategoryId && !activeType && !activeListingKind ? styles.categoryLinkActive : ""
          }`}
        >
          Tất cả
        </Link>
        <Link
          href="/search?type=SERVICE"
          className={`${styles.categoryLink} ${
            activeType === "SERVICE" ? styles.categoryLinkActive : ""
          }`}
        >
          Dịch vụ
        </Link>
        <Link
          href="/search?type=PRODUCT&listingKind=RESALE"
          className={`${styles.categoryLink} ${
            activeListingKind === "RESALE" ? styles.categoryLinkActive : ""
          }`}
        >
          Thanh lý
        </Link>
        {rootCategories.map((cat) => {
          const isCurrent = Boolean(cat.id && activeCategoryId === cat.id);
          return (
            <div
              key={cat.id ?? cat.slug ?? cat.name}
              className={styles.categoryItem}
              onMouseEnter={() => handleEnterCategory(cat)}
            >
              <Link
                href={cat.id ? `/search?categoryId=${encodeURIComponent(cat.id)}` : "/search"}
                className={`${styles.categoryLink} ${isCurrent ? styles.categoryLinkActive : ""}`}
                onClick={() => setHoveredCat(null)}
              >
                {cat.name}
              </Link>
            </div>
          );
        })}
      </nav>

      <Suspense fallback={<HeaderSearchForm />}>
        <HeaderSearch />
      </Suspense>

      {hoveredCat && hoveredChildren.length > 0 && (
        <div
          className={styles.megaDropdown}
          onMouseEnter={handleEnterMega}
          onMouseLeave={handleLeaveArea}
          data-testid="mercur-mega-menu"
        >
          <div className={styles.megaInner}>
            <div className={styles.megaHeadingCol}>
              <h3 className={styles.megaTitle}>{hoveredCat.name}</h3>
              <Link
                href={
                  hoveredCat.id
                    ? `/search?categoryId=${encodeURIComponent(hoveredCat.id)}`
                    : "/search"
                }
                className={styles.megaViewAll}
                onClick={() => setHoveredCat(null)}
              >
                <span>Xem toàn bộ</span>
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </Link>
            </div>
            <div className={styles.megaGrid}>
              {hoveredChildren.map((child) => (
                <Link
                  key={child.id ?? child.slug ?? child.name}
                  href={
                    child.id
                      ? `/search?categoryId=${encodeURIComponent(child.id)}`
                      : "/search"
                  }
                  className={styles.megaChildLink}
                  onClick={() => setHoveredCat(null)}
                >
                  {child.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function BuyerDesktopHeader() {
  const pathname = usePathname() ?? "/";
  const { location } = useBrowseLocation();
  const [locationOpen, setLocationOpen] = useState(false);
  const cartCount = useCartCount();
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const updateHeight = () => {
      document.documentElement.style.setProperty(
        "--buyer-desktop-header-height",
        `${header.getBoundingClientRect().height}px`
      );
    };
    updateHeight();
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateHeight) : undefined;
    observer?.observe(header);
    window.addEventListener("resize", updateHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateHeight);
      document.documentElement.style.removeProperty("--buyer-desktop-header-height");
    };
  }, []);

  useEffect(() => {
    if (!locationOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLocationOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [locationOpen]);

  return (
    <header
      className={`buyer-desktop-header ${styles.header}`}
      ref={headerRef}
      data-testid="header"
    >
      {/* Mercur Tier 1: Left Primary Links | Center Wordmark | Right Utility Actions */}
      <div className={styles.topBar} data-testid="header-top">
        <nav className={styles.leftNav} aria-label="Điều hướng Buyer">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.parentLink} ${active ? styles.parentLinkActive : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={styles.centerLogo}>
          <Link
            className={styles.brandWordmark}
            href="/"
            aria-label="CoVie - Trang chủ"
            data-testid="header-logo-link"
          >
            COVIE
          </Link>
        </div>

        <div className={styles.rightActions} data-testid="header-actions">
          <div className={styles.locationWrap}>
            <button
              className={styles.locationTrigger}
              type="button"
              aria-expanded={locationOpen}
              aria-controls="buyer-desktop-location-popover"
              onClick={() => setLocationOpen((open) => !open)}
            >
              <MapPin size={15} weight="regular" aria-hidden="true" />
              <span className={styles.locationLabel}>
                {location?.label ?? "Chọn khu vực"}
              </span>
              <CaretDown
                size={12}
                weight="bold"
                className={`${styles.locationCaret} ${locationOpen ? styles.locationCaretOpen : ""}`}
                aria-hidden="true"
              />
            </button>
            {locationOpen && (
              <div className={styles.locationPopover} id="buyer-desktop-location-popover">
                <LocationChooser
                  onComplete={() => setLocationOpen(false)}
                  onCancel={() => setLocationOpen(false)}
                />
              </div>
            )}
          </div>

          <Link href="/seller" className={styles.sellLink}>
            <Storefront size={15} weight="regular" aria-hidden="true" />
            <span>Cửa hàng</span>
          </Link>

          <ThemeToggle className={styles.iconAction} />

          <Link
            href="/me/notifications"
            className={styles.iconAction}
            aria-label="Thông báo"
          >
            <Bell size={19} weight="regular" aria-hidden="true" />
          </Link>

          <Link
            href="/me"
            className={styles.iconAction}
            aria-label="Tài khoản cá nhân"
          >
            <User size={19} weight="regular" aria-hidden="true" />
          </Link>

          <Link
            href="/cart"
            className={styles.iconAction}
            aria-label="Mở giỏ hàng"
          >
            <ShoppingBag size={19} weight="regular" aria-hidden="true" />
            {cartCount > 0 && (
              <span
                className={styles.cartBadge}
                aria-label={`${cartCount} món trong giỏ hàng`}
              >
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Mercur Tier 2: Category Navigation + Hover Mega Menu + Search */}
      <Suspense fallback={null}>
        <CategoryNavbarBar />
      </Suspense>
    </header>
  );
}
