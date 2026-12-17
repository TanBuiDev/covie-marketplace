"use client";

import Image from "next/image";
import Link from "next/link";
import { AdSlot } from "@/features/ads/ad-slot";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { components } from "@covie/api-client";
import {
  ArrowRight,
  Lightning,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  SquaresFour,
  Star,
  Storefront,
  Wrench,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { CategoryBadge } from "@/components/ui/category-icon";
import { CoVieIcon } from "@/components/ui/covie-icon";
import { HomeHeroBento } from "./home-hero-bento";
import { discoverCatalogItems, listPublicCategories } from "@/features/catalog/catalog-api";
import { LocationChooser } from "@/features/location/location-chooser";
import { useBrowseLocation } from "@/features/location/use-browse-location";
import { locationToSearchParams, toDiscoveryLocation } from "@/features/location/location-context";
import { HOME_SECTIONS, homeDiscoveryFilters, type HomeSectionDefinition, type HomeSectionKey } from "./home-data";
import { MarketplaceProductCard } from "@/features/marketplace-view/marketplace-product-card";
import { SocialFeedProvider } from "@/features/marketplace-view/social-feed";
import { MarketplaceViewToggle } from "@/features/marketplace-view/marketplace-view-toggle";
import { useMarketplaceView } from "@/features/marketplace-view/use-marketplace-view";
import type { MarketplaceViewMode } from "@/features/marketplace-view/marketplace-view-preference";
import viewStyles from "@/features/marketplace-view/marketplace-view.module.css";
import styles from "./home-screen.module.css";

type Category = components["schemas"]["CategorySummary"];
type CatalogItem = components["schemas"]["CatalogItemSummaryResponse"];
type SectionState = { status: "loading" | "ready" | "error"; items: CatalogItem[] };

const DISCOVERY_SHORTCUTS = [
  { label: "Tất cả", icon: SquaresFour, href: "/search" },
  { label: "Gần nhất", icon: Lightning, href: "/search?sort=DISTANCE" },
  { label: "Đang mở cửa", icon: Storefront, href: "/search?openNow=true&sort=DISTANCE" },
  { label: "Đồ thanh lý", icon: Package, href: "/search?type=PRODUCT&listingKind=RESALE&sort=DISTANCE" },
  { label: "Dịch vụ tại nhà", icon: Wrench, href: "/search?type=SERVICE&sort=DISTANCE" },
];

const MERCUR_STYLE_LINKS = [
  { id: "products", label: "Sản phẩm nội khu", href: "/search?type=PRODUCT&sort=DISTANCE" },
  { id: "services", label: "Dịch vụ tại nhà", href: "/search?type=SERVICE&sort=DISTANCE" },
  { id: "resale", label: "Đồ thanh lý", href: "/search?type=PRODUCT&listingKind=RESALE&sort=DISTANCE" },
  { id: "needs", label: "Chợ nhu cầu cư dân", href: "/needs" },
  { id: "seller", label: "Mở gian hàng cư dân", href: "/seller" },
] as const;

function formatDistance(distance?: number) {
  if (distance == null) return null;
  return distance < 1_000
    ? `${Math.round(distance)} m`
    : `${(distance / 1_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km`;
}

function ProductSection({
  definition,
  state,
  retry,
  mode,
}: {
  definition: HomeSectionDefinition;
  state: SectionState;
  retry: () => void;
  mode: MarketplaceViewMode;
}) {
  const searchParams = new URLSearchParams();
  if (definition.filters.type) searchParams.set("type", definition.filters.type);
  if (definition.filters.listingKind === "RESALE") searchParams.set("listingKind", "RESALE");
  searchParams.set("sort", "DISTANCE");
  const { location } = useBrowseLocation();
  const itemLocationParams = locationToSearchParams(toDiscoveryLocation(location));
  const itemSuffix = itemLocationParams.size ? `?${itemLocationParams}` : "";

  return (
    <section
      className={styles.sectionContainer}
      aria-labelledby={`${definition.key}-title`}
    >
      <div className={styles.sectionHeading}>
        <div className={styles.headingTitleGroup}>
          <h2 id={`${definition.key}-title`}>{definition.title}</h2>
          {state.status === "ready" && state.items.length > 0 && (
            <span className={styles.itemCountBadge}>{state.items.length} món</span>
          )}
        </div>
        <div className={styles.headingActionGroup}>
          {state.status === "ready" && state.items.length > 0 && (
            <Link href={`/search?${searchParams}`}>Xem tất cả</Link>
          )}
        </div>
      </div>

      {state.status === "loading" && (
        <div
          className={styles.skeletonGrid}
          aria-label={`Đang tải ${definition.title.toLocaleLowerCase("vi-VN")}`}
        >
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {state.status === "error" && (
        <div className={styles.inlineState} role="alert">
          <p>{definition.errorMessage}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={retry}
            aria-label={`Thử lại ${definition.title.toLocaleLowerCase("vi-VN")}`}
          >
            Thử lại
          </Button>
        </div>
      )}
      {state.status === "ready" && state.items.length === 0 && (
        <p className={styles.emptyState}>{definition.emptyMessage}</p>
      )}
      {state.status === "ready" && state.items.length > 0 && (
        <SocialFeedProvider
          itemIds={state.items.flatMap((item) => (item.id ? [item.id] : []))}
          enabled={mode === "social"}
        >
          <div
            className={`${viewStyles.grid} ${
              mode === "social" ? viewStyles.gridSocial : viewStyles.gridCatalog
            }`}
          >
            {state.items.map((item) => (
              <MarketplaceProductCard
                key={item.id}
                item={item}
                mode={mode}
                href={`/items/${item.id}${itemSuffix}`}
              />
            ))}
          </div>
        </SocialFeedProvider>
      )}
    </section>
  );
}

type FeaturedMerchant = {
  id: string;
  name: string;
  locationName?: string;
  distanceMeters?: number;
  itemCount: number;
};

function getMerchantInitials(name?: string) {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  return words.slice(-2).map((w) => w[0]?.toLocaleUpperCase("vi-VN")).join("") || "CV";
}

function FeaturedMerchantsSection({ merchants }: { merchants: FeaturedMerchant[] }) {
  if (merchants.length === 0) return null;

  return (
    <section
      className={styles.sectionContainer}
      aria-labelledby="featured-merchants-title"
    >
      <div className={styles.sectionHeading}>
        <div className={styles.headingTitleGroup}>
          <h2 id="featured-merchants-title">Gian hàng &amp; Thợ uy tín gần bạn</h2>
          <span className={styles.itemCountBadge}>
            <Star size={13} weight="fill" aria-hidden="true" /> Tin chọn
          </span>
        </div>
        <div className={styles.headingActionGroup}>
          <Link href="/search?sort=DISTANCE">Khám phá chợ</Link>
        </div>
      </div>

      <div className={styles.merchantCarousel}>
        {merchants.map((merchant) => {
          const distanceStr = formatDistance(merchant.distanceMeters);
          return (
            <div key={merchant.id} className={styles.merchantCard}>
              <div className={styles.merchantHeader}>
                <div className={styles.merchantAvatar} aria-hidden="true">
                  {getMerchantInitials(merchant.name)}
                </div>
                <div className={styles.merchantInfo}>
                  <h3 className={styles.merchantName}>{merchant.name}</h3>
                  <span className={styles.merchantVerified}>
                    <ShieldCheck size={13} weight="regular" aria-hidden="true" /> Gian hàng nội khu
                  </span>
                </div>
              </div>
              <div className={styles.merchantSubtext}>
                <span className={styles.merchantSubtextItem}>
                  <MapPin size={13} weight="regular" aria-hidden="true" />{" "}
                  {distanceStr ? `${distanceStr} · ` : ""}
                  {merchant.locationName ?? "Nội khu"}
                </span>
                <span className={styles.merchantSubtextItem}>
                  <ShoppingBag size={13} weight="regular" aria-hidden="true" />{" "}
                  {merchant.itemCount} món &amp; dịch vụ
                </span>
              </div>
              <Link href={`/merchants/${merchant.id}`} className={styles.merchantCta}>
                <span>Ghé gian hàng</span>
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function HomeScreen() {
  const { hydrated, location } = useBrowseLocation();
  const { mode: viewMode, changeMode: setViewMode } = useMarketplaceView("catalog");
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesStatus, setCategoriesStatus] = useState<"loading" | "ready" | "error">("loading");
  const [showLocationChooser, setShowLocationChooser] = useState(false);
  const initialSections = useMemo<Record<HomeSectionKey, SectionState>>(
    () => ({
      nearby: { status: "loading", items: [] },
      services: { status: "loading", items: [] },
      resale: { status: "loading", items: [] },
    }),
    []
  );
  const [sections, setSections] = useState(initialSections);

  const loadCategories = useCallback(async () => {
    try {
      const result = await listPublicCategories();
      setCategories(
        [...result].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).slice(0, 6)
      );
      setCategoriesStatus("ready");
    } catch {
      setCategoriesStatus("error");
    }
  }, []);

  const loadSection = useCallback(
    async (definition: HomeSectionDefinition) => {
      if (!location) return;
      try {
        const result = await discoverCatalogItems(homeDiscoveryFilters(definition, location));
        setSections((current) => ({
          ...current,
          [definition.key]: { status: "ready", items: result.page?.items ?? [] },
        }));
      } catch {
        setSections((current) => ({
          ...current,
          [definition.key]: { status: "error", items: [] },
        }));
      }
    },
    [location]
  );

  useEffect(() => {
    let active = true;
    void listPublicCategories()
      .then((result) => {
        if (!active) return;
        setCategories(
          [...result].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).slice(0, 6)
        );
        setCategoriesStatus("ready");
      })
      .catch(() => {
        if (active) setCategoriesStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !location) return;
    let active = true;
    for (const definition of HOME_SECTIONS) {
      void discoverCatalogItems(homeDiscoveryFilters(definition, location))
        .then((result) => {
          if (!active) return;
          setSections((current) => ({
            ...current,
            [definition.key]: { status: "ready", items: result.page?.items ?? [] },
          }));
        })
        .catch(() => {
          if (active) {
            setSections((current) => ({
              ...current,
              [definition.key]: { status: "error", items: [] },
            }));
          }
        });
    }
    return () => {
      active = false;
    };
  }, [hydrated, location]);

  const featuredMerchants = useMemo(() => {
    const map = new Map<string, FeaturedMerchant>();
    for (const item of [...sections.nearby.items, ...sections.services.items]) {
      if (!item.merchant?.id) continue;
      const existing = map.get(item.merchant.id);
      if (existing) {
        existing.itemCount++;
      } else {
        map.set(item.merchant.id, {
          id: item.merchant.id,
          name: item.merchant.name ?? "Gian hàng địa phương",
          locationName: item.resolvedLocation?.name,
          distanceMeters: item.resolvedLocation?.distanceMeters,
          itemCount: 1,
        });
      }
    }
    return Array.from(map.values()).slice(0, 6);
  }, [sections.nearby.items, sections.services.items]);

  const nearbyDef = HOME_SECTIONS.find((s) => s.key === "nearby");
  const servicesDef = HOME_SECTIONS.find((s) => s.key === "services");
  const resaleDef = HOME_SECTIONS.find((s) => s.key === "resale");

  return (
    <div className={styles.home}>
      <AdSlot placement="HOME_HERO" className={styles.heroAdSlot} />

      {/* 1. Mercur Hero Split */}
      <HomeHeroBento
        locationLabel={location?.label}
        onSelectLocation={() => setShowLocationChooser(true)}
      />

      {/* Mobile-only quick search trigger */}
      <div className={styles.searchContainer}>
        <Link className={styles.search} href="/search" aria-label="Tìm món đồ, dịch vụ...">
          <CoVieIcon name="search" />
          <span>Tìm món đồ, dịch vụ...</span>
          <CoVieIcon className={styles.filterIcon} name="filter" />
        </Link>
      </div>

      {/* Quick Discovery Shortcuts & View Mode Switcher */}
      {hydrated && location && (
        <div className={styles.discoveryControls}>
          <div className={styles.discoveryShortcuts} aria-label="Bộ lọc nhanh">
            {DISCOVERY_SHORTCUTS.map((shortcut) => {
              const Icon = shortcut.icon;
              return (
                <Link key={shortcut.label} href={shortcut.href} className={styles.shortcutPill}>
                  <Icon size={15} weight="regular" aria-hidden="true" />
                  <span>{shortcut.label}</span>
                </Link>
              );
            })}
          </div>
          <div className={styles.marketplaceModeToolbar}>
            <span>Chế độ xem</span>
            <MarketplaceViewToggle mode={viewMode} onModeChange={setViewMode} />
          </div>
        </div>
      )}

      {!hydrated && <div className={styles.pageLoading} aria-label="Đang tải trang chủ" />}

      {hydrated && !location && (
        <section className={styles.locationState} aria-labelledby="location-state-title">
          <CoVieIcon name="location" />
          <h2 id="location-state-title">Chọn vị trí để xem chợ gần bạn</h2>
          <p>
            CoVie dùng vị trí để ưu tiên sản phẩm, dịch vụ và đồ thanh lý ở khu vực của bạn.
          </p>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setShowLocationChooser((open) => !open)}
          >
            Chọn vị trí
          </Button>
          {showLocationChooser && (
            <div className={styles.locationChooser}>
              <LocationChooser
                onComplete={() => setShowLocationChooser(false)}
                onCancel={() => setShowLocationChooser(false)}
              />
            </div>
          )}
        </section>
      )}

      {/* 2. Mercur Trending Listings ("Gần bạn") */}
      {hydrated && location && nearbyDef && (
        <ProductSection
          definition={nearbyDef}
          state={sections[nearbyDef.key]}
          mode={viewMode}
          retry={() => {
            setSections((current) => ({
              ...current,
              [nearbyDef.key]: { status: "loading", items: [] },
            }));
            void loadSection(nearbyDef);
          }}
        />
      )}

      {/* 3. Mercur HomeCategories ("Khám phá danh mục" with square -> circle hover morph) */}
      <section className={styles.sectionContainer} aria-labelledby="categories-title">
        <div className={styles.sectionHeading}>
          <h1 id="categories-title">Khám phá danh mục</h1>
          <div className={styles.headingActionGroup}>
            <Link href="/search">Xem tất cả danh mục</Link>
          </div>
        </div>
        {categoriesStatus === "loading" && (
          <div className={styles.categorySkeletons} aria-label="Đang tải danh mục">
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
        {categoriesStatus === "error" && (
          <div className={styles.inlineState} role="alert">
            <p>Không thể tải danh mục.</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setCategoriesStatus("loading");
                void loadCategories();
              }}
            >
              Thử lại
            </Button>
          </div>
        )}
        {categoriesStatus === "ready" && categories.length === 0 && (
          <p className={styles.emptyState}>Chưa có danh mục để khám phá.</p>
        )}
        {categoriesStatus === "ready" && categories.length > 0 && (
          <div className={styles.categoryGrid}>
            {categories.map((category) => (
              <Link
                href={`/search?categoryId=${category.id}`}
                key={category.id ?? category.slug ?? category.name}
                className={styles.categoryCard}
              >
                <CategoryBadge category={category} size="large" />
                <span className={styles.categoryName}>{category.name ?? "Danh mục"}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 4. Mercur High-Contrast Dark BannerSection (Need Marketplace Spotlight) */}
      <section className={styles.bannerSection} aria-labelledby="mercur-need-banner-title">
        <div className={styles.bannerGrid}>
          <div className={styles.bannerTextPanel}>
            <div>
              <span className={styles.bannerTag}>#NHU CẦU CƯ DÂN</span>
              <h2 id="mercur-need-banner-title" className={styles.bannerHeading}>
                Đăng nhu cầu — Hàng xóm phản hồi ngay
              </h2>
              <p className={styles.bannerCopy}>
                Cần tìm đồ gia dụng, đặt cơm văn phòng, sửa điện lạnh hay tìm thợ uy tín
                ngay trong khu đô thị? Đăng tin nhu cầu để các gian hàng nội khu gửi báo
                giá trực tiếp cho bạn.
              </p>
            </div>
            <div className={styles.bannerActions}>
              <Link href="/needs/new" className={styles.bannerPrimaryCta}>
                <span>Đăng nhu cầu</span>
                <ArrowRight size={15} weight="bold" aria-hidden="true" />
              </Link>
              <Link href="/needs" className={styles.bannerSecondaryCta}>
                Xem bảng tin nhu cầu
              </Link>
            </div>
          </div>
          <div className={styles.bannerImageCol}>
            <Image
              src="/images/mercur/banner.jpg"
              alt="Cộng đồng cư dân CoVie trao đổi hàng hóa và dịch vụ"
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className={styles.bannerImage}
            />
          </div>
        </div>
      </section>

      {/* 5. Services & Resale Listings */}
      {hydrated && location && (
        <>
          <AdSlot placement="IN_FEED" />
          {servicesDef && (
            <ProductSection
              definition={servicesDef}
              state={sections[servicesDef.key]}
              mode={viewMode}
              retry={() => {
                setSections((current) => ({
                  ...current,
                  [servicesDef.key]: { status: "loading", items: [] },
                }));
                void loadSection(servicesDef);
              }}
            />
          )}
          {resaleDef && (
            <ProductSection
              definition={resaleDef}
              state={sections[resaleDef.key]}
              mode={viewMode}
              retry={() => {
                setSections((current) => ({
                  ...current,
                  [resaleDef.key]: { status: "loading", items: [] },
                }));
                void loadSection(resaleDef);
              }}
            />
          )}
        </>
      )}

      {/* 6. Mercur ShopByStyleSection ("KHÁM PHÁ THEO LOẠI HÌNH") */}
      <section className={styles.sectionContainer} aria-labelledby="mercur-style-title">
        <div className={styles.sectionHeading}>
          <h2 id="mercur-style-title">Khám phá theo loại hình</h2>
        </div>
        <div className={styles.styleGrid}>
          <div className={styles.styleListPanel}>
            {MERCUR_STYLE_LINKS.map((item) => (
              <Link key={item.id} href={item.href} className={styles.styleLink}>
                <span>{item.label}</span>
                <ArrowRight
                  size={24}
                  weight="regular"
                  className={styles.styleLinkArrow}
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
          <div className={styles.styleImageCol}>
            <Image
              src="/images/mercur/style.jpg"
              alt="Không gian sống hiện đại và sản phẩm thiết yếu cư dân CoVie"
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className={styles.styleImage}
            />
          </div>
        </div>
      </section>

      {/* 7. Featured Neighborhood Merchants */}
      {hydrated && location && <FeaturedMerchantsSection merchants={featuredMerchants} />}
    </div>
  );
}
