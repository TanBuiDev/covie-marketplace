import {ShoppingResume} from '@/components/buyer/shopping'
import { homeCardImageProps } from '@/lib/home-card-images';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Lock,
  MapPin,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { getCanonicalRootCategories, getHomeCategoryTiles } from '@/lib/covie-api';
import { fetchCatalogItems, fetchCategoriesWithChildren, fetchItemReviews, fetchRatingsForItems, fetchPublicStorefrontCms } from '@/lib/covie-server-api';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { discoveryAreaLabel, isPublicBrowseScope } from '@/lib/covie-areas';
import { CatalogReadRecovery } from '@/components/enterprise/CatalogReadRecovery';
import { CatalogScopeReset } from '@/components/enterprise/CatalogScopeReset';
import { CategoryCarousel } from '@/components/enterprise/CategoryCarousel';
import { EnterpriseProductCard } from '@/components/enterprise/EnterpriseProductCard';
import { FloatingHeroVisual } from '@/components/enterprise/FloatingHeroVisual';
import { StorefrontCmsNotice } from '@/components/enterprise/StorefrontCmsNotice';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const cms = await fetchPublicStorefrontCms();
  const canonicalUrl = cms?.seo?.canonicalBaseUrl?.trim();
  return {
    alternates: {
      canonical: canonicalUrl || '/',
    },
  };
}

const SHOP_BY_NEED = [
  {
    title: 'Mua sắm sản phẩm',
    subtitle: 'Khám phá sản phẩm từ các cửa hàng trong nhiều ngành hàng.',
    image: '/studio/need-fresh.jpg',
    href: '/categories?type=PRODUCT&listingKind=STANDARD',
  },
  {
    title: 'Dịch vụ tận nhà uy tín',
    subtitle: 'Sửa khóa, vệ sinh nhà cửa và tiện ích khu dân cư đặt gói nhanh.',
    image: '/studio/need-services.jpg',
    href: '/categories?type=SERVICE',
  },
  {
    title: 'Đồ thanh lý chọn lọc',
    subtitle: 'Nội thất và đồ dùng chất lượng cao từ cư dân cùng khu vực.',
    image: '/studio/need-resale.jpg',
    href: '/categories?listingKind=RESALE',
  },
];

export default async function HomePage() {
  const activeArea = await getActiveAreaFromCookies();
  const [allCategories, catalogRes, publicCms] = await Promise.all([
    fetchCategoriesWithChildren(),
    fetchCatalogItems({ limit: 12, page: 1, lat: activeArea.lat, lng: activeArea.lng, sort: isPublicBrowseScope(activeArea) ? 'DISCOVERY' : 'DISTANCE' }),
    fetchPublicStorefrontCms(),
  ]);

  const cmsBlocksBySlot = new Map(
    (publicCms?.blocks || []).filter((b) => b.enabled).map((b) => [b.slotKey, b])
  );
  const siteNoticeBlock = cmsBlocksBySlot.get('SITE_NOTICE') || null;
  const heroBlock = cmsBlocksBySlot.get('HERO_TOP') || null;
  const storedHeroSubtitle = heroBlock?.subtitle;
  const heroSubtitle = storedHeroSubtitle === 'Khám phá thực phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng đã xác minh ngay gần bạn.'
    ? 'Khám phá thực phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng ngay gần bạn.'
    : storedHeroSubtitle;
  const collectionBlock = cmsBlocksBySlot.get('HOME_COLLECTION') || null;

  const rawMaxItems = collectionBlock?.configJson?.maxItems;
  const maxCollectionItems =
    typeof rawMaxItems === 'number' && Number.isFinite(rawMaxItems) && rawMaxItems >= 1
      ? Math.min(24, Math.floor(rawMaxItems))
      : null;

  const items = catalogRes.items;
  const visibleCollectionItems = maxCollectionItems ? items.slice(0, maxCollectionItems) : items;
  const canonicalCategories = getCanonicalRootCategories(allCategories);

  // One summary batch; only items with real reviews need detailed excerpts.
  // The homepage shows at most four excerpts, so cap detail fetches at four.
  const ratingsByItemId = await fetchRatingsForItems(items.map(item => item.id));
  const reviewBatches = await Promise.all(items.filter(item => (ratingsByItemId[item.id]?.reviewCount ?? 0) > 0)
    .slice(0, 4).map(async item => ({ item, reviews: await fetchItemReviews(item.id) })));

  const allVerifiedReviews: Array<{
    id: string;
    rating: number;
    comment: string;
    reviewerName: string;
    createdAt: string;
    itemName: string;
    itemId: string;
  }> = [];

  for (const entry of reviewBatches) {
    for (const r of entry.reviews.items) {
      allVerifiedReviews.push({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        reviewerName: r.reviewer?.displayName || 'Khách hàng CoVie',
        createdAt: r.createdAt,
        itemName: entry.item.name,
        itemId: entry.item.id,
      });
    }
  }

  // Unique real merchants from live catalog
  const merchantsMap = new Map<string, { id: string; name: string; slug: string }>();
  for (const item of items) {
    if (item.merchant?.id && !merchantsMap.has(item.merchant.id)) {
      merchantsMap.set(item.merchant.id, item.merchant);
    }
  }
  const uniqueMerchants = Array.from(merchantsMap.values());

  const categoryTiles = getHomeCategoryTiles(canonicalCategories);

  const summaryComplete = items.every(item => Object.hasOwn(ratingsByItemId, item.id));
  const shownSummaries = Object.values(ratingsByItemId);
  const totalVerifiedReviews = summaryComplete
    ? shownSummaries.reduce((sum, rating) => sum + rating.reviewCount, 0)
    : allVerifiedReviews.length;
  const weightedRating = summaryComplete
    ? shownSummaries.reduce((sum, rating) => sum + rating.reviewCount * rating.averageRating, 0)
    : allVerifiedReviews.reduce((sum, review) => sum + review.rating, 0);
  const avgRatingOverall = totalVerifiedReviews > 0 ? (weightedRating / totalVerifiedReviews).toFixed(1) : null;

  return (
    <main id="main-content" className="bg-[#FAF8F4]">
      <StorefrontCmsNotice initialNotice={siteNoticeBlock} />
      {/* 1. CoVie Warm Ivory Editorial Hero Banner — warm straw sunlight, golden rice panicles & soft shadow */}
      <section
        className="relative overflow-hidden covie-hero-ivory"
        data-testid="home-hero"
      >
        {/* Dedicated static decorative background layer (viewport-specific WebP, zero pointer/focus, ivory CSS fallback) */}
        <div
          aria-hidden="true"
          data-testid="hero-bong-lua-bg"
          className="covie-hero-bong-lua-layer pointer-events-none absolute inset-0 select-none overflow-hidden"
        >
          <picture className="block h-full w-full">
            <source
              media="(min-width: 1024px)"
              srcSet="/studio/hero-bong-lua-desktop.webp"
              type="image/webp"
            />
            <img
              src="/studio/hero-bong-lua-mobile.webp"
              alt=""
              aria-hidden="true"
              decoding="async"
              fetchPriority="high"
              data-testid="hero-bong-lua-img"
              className="h-full w-full object-fill"
            />
          </picture>
        </div>
        {/* Selective top mist dissolving the header-to-hero seam into #FAF8F4 while preserving rice panicle clarity */}
        <div
          aria-hidden="true"
          data-testid="hero-top-blend"
          className="covie-hero-top-blend pointer-events-none absolute inset-x-0 top-0 z-[1] select-none"
        />

        <div className="mercur-container relative z-10 grid grid-cols-1 items-center gap-6 py-6 sm:py-8 lg:min-h-[484px] lg:grid-cols-12 lg:gap-8 lg:py-0">
          <div className="max-w-[560px] lg:col-span-6 lg:pb-16 lg:pt-12">
            <div
              data-testid="hero-area-chip"
              className="mb-2.5 inline-flex max-w-[calc(100%-52px)] items-center gap-1.5 rounded-full border border-[#C3E2CB] bg-[#E6F3EB] px-3 py-1 text-[12px] font-medium text-[#065F46] sm:max-w-full lg:mb-3"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#047857]" aria-hidden="true" />
              <span className="truncate">{isPublicBrowseScope(activeArea) ? 'Khám phá danh mục công khai TP.HCM' : `Đang khám phá: ${discoveryAreaLabel(activeArea)}`}</span>
            </div>
            <h1 className="covie-type-hero text-[#252824]" data-testid="cms-hero-title">
              {heroBlock?.title || 'Sản phẩm & dịch vụ tin cậy, đúng giá khu vực.'}
            </h1>
            <p
              className="mt-2.5 max-w-[490px] text-[14px] leading-relaxed text-[#555C54] sm:text-[15px] lg:mt-3.5 lg:text-[16px]"
              data-testid="cms-hero-subtitle"
            >
              {heroSubtitle ||
                'Khám phá thực phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng ngay gần bạn.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5 lg:mt-6">
              <Link
                href={heroBlock?.ctaHref || '/categories'}
                data-testid="cms-hero-cta"
                className="covie-btn-primary inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-5 text-[14px] font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B] lg:px-6"
              >
                <span>{heroBlock?.ctaLabel || 'Khám phá ngay'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/nearby" className="inline-flex min-h-10 items-center gap-2 font-semibold text-emerald-800 underline underline-offset-4">Bản đồ quanh bạn</Link>
              <Link
                href="/needs"
                className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-semibold text-[#065F46] underline decoration-[#047857]/45 underline-offset-4 transition-colors duration-150 hover:text-[#064E3B] hover:decoration-[#064E3B]"
              >
                <span>Đăng nhu cầu tìm mua</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right / Stacked Mobile visual: 3 geometrically separated Cycles RGBA subjects (basket, teapot, camera; zero overlap) */}
          <div className="pointer-events-none mx-auto w-full max-w-[270px] sm:max-w-[360px] lg:col-span-6 lg:mx-0 lg:flex lg:max-w-none lg:items-center lg:justify-end lg:pb-4 lg:pt-14">
            <FloatingHeroVisual basePath="/images/hero/v2" />
          </div>
        </div>
      </section>

      {/* 2. 4-Item Trust Strip (seamless warm ivory continuation from Hero foot) */}
      <section className="border-b border-[#DEDAD1] bg-[#FAF8F4]">
        <div className="mercur-container grid grid-cols-2 gap-x-4 gap-y-2.5 py-3.5 text-[13px] leading-5 font-medium text-[#555C54] sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-10 sm:gap-y-4 sm:py-5 sm:text-[14px]">
          <div className="flex items-center gap-2.5">
            <Truck className="h-5 w-5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
            <span>Giao nhanh trong khu vực</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
            <span>Bảo đảm &amp; đổi trả minh bạch</span>
          </div>
          <div className="flex items-center gap-2.5">
            <BadgeCheck className="h-5 w-5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
            <span>Gian hàng địa phương</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
            <span>Quy trình đặt hàng rõ ràng</span>
          </div>
        </div>
      </section>

      {/* 3. Shop by Category Rail (Canonical taxonomy only) */}
      <CategoryCarousel title="Khám phá theo danh mục" categories={categoryTiles} />

      <ShoppingResume/>
      {/* 4. Shop by Need 3-Column Editorial Cards (aligned directly in Mercur section rhythm) */}
      <section className="mercur-container py-10 lg:py-14">
        <h2 className="covie-type-section mb-6 text-[#252824]">
          Mua theo nhu cầu
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {SHOP_BY_NEED.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group relative flex aspect-[4/4.4] w-full flex-col justify-end overflow-hidden rounded-[22px] border border-[#DEDAD1] bg-[#252824] p-7 text-white"
            >
              <img
                {...homeCardImageProps(card.image, '(min-width: 1520px) 472px, (min-width: 768px) 32vw, calc(100vw - 32px)')}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1A1E1A]/85 via-[#1A1E1A]/28 to-transparent" />
              <div className="relative z-10">
                <h3 className="covie-type-campaign text-[22px] text-white sm:text-[24px]">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-[14px] leading-snug text-white/90">
                  {card.subtitle}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-white">
                  <span>Khám phá ngay</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Featured Live CoVie Catalog Grid */}
      <section className="mercur-container py-10 lg:py-14" data-testid="cms-home-collection">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="covie-type-section text-[#252824]" data-testid="cms-home-collection-title">
              {collectionBlock?.title || (isPublicBrowseScope(activeArea) ? 'Khám phá trên CoVie' : 'Mặt hàng gần bạn')}
            </h2>
            <p
              className="mt-1 text-[14px] leading-5 text-[#555C54]"
              data-testid="cms-home-collection-subtitle"
            >
              {collectionBlock?.subtitle ||
                (isPublicBrowseScope(activeArea) ? 'Sản phẩm và dịch vụ công khai tại TP.HCM. Bạn có thể chọn khu vực nếu muốn.' : 'Mặt hàng và gói dịch vụ trong phạm vi khám phá đã chọn.')}
            </p>
          </div>
          <Link
            href={collectionBlock?.ctaHref || '/categories'}
            data-testid="cms-home-collection-cta"
            className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#047857] transition-colors duration-150 hover:text-[#065F46]"
          >
            <span>
              {collectionBlock?.ctaLabel || 'Xem tất cả'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {catalogRes.unavailable ? <CatalogReadRecovery failure={catalogRes.failure} /> : visibleCollectionItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {visibleCollectionItems.map((item) => (
              <EnterpriseProductCard
                key={item.id}
                item={item}
                imageSizes="(min-width: 1520px) 349px, (min-width: 1024px) 24vw, (min-width: 640px) 48vw, calc(100vw - 32px)"
                rating={ratingsByItemId[item.id]}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-4 rounded-2xl border border-[#DEDAD1] bg-white p-10 text-center text-[14px] text-[#555C54]">
            <p>Chưa tìm thấy mặt hàng trong phạm vi khám phá hiện tại.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <CatalogScopeReset />
              <Link href="/categories" className="inline-flex min-h-10 items-center rounded-full bg-[#047857] px-4 font-semibold text-white">Xem danh mục sản phẩm</Link>
            </div>
          </div>
        )}
      </section>

      {/* 6. Verified Customer Reviews */}
      {allVerifiedReviews.length > 0 && (
        <section className="mercur-container py-10 lg:py-14">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="covie-type-section text-[#252824]">
              Khách hàng đánh giá
            </h2>
            {avgRatingOverall && (
              <div className="flex items-center gap-2 text-[14px]">
                <span className="text-[18px] font-bold tabular-nums text-[#252824]">
                  {avgRatingOverall}
                </span>
                <div className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="h-4 w-4 fill-[#D97706] text-[#D97706]" />
                  ))}
                </div>
                <span className="text-[#555C54]">
                  trên 5 · {totalVerifiedReviews} đánh giá đã xác minh
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {allVerifiedReviews.slice(0, 4).map((rev) => (
              <Link
                key={rev.id}
                href={`/products/${rev.itemId}`}
                className="flex flex-col justify-between rounded-[20px] border border-[#DEDAD1] bg-white p-6 transition-colors duration-150 hover:border-[#797F75]/60 hover:bg-[#F1EEE8]/65"
              >
                <div>
                  <div className="mb-3 flex items-center gap-0.5" aria-label={`${rev.rating} trên 5 sao`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        aria-hidden="true"
                        className={`h-4 w-4 ${
                          n <= rev.rating
                            ? 'fill-[#D97706] text-[#D97706]'
                            : 'fill-[#DEDAD1] text-[#DEDAD1]'
                        }`}
                      />
                    ))}
                  </div>
                  <h3 className="text-[15px] font-semibold text-[#252824]">{rev.itemName}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#555C54]">
                    “{rev.comment}”
                  </p>
                </div>

                <div className="mt-5 border-t border-[#DEDAD1]/80 pt-3.5 text-[12px]">
                  <div className="flex items-center gap-1.5 font-semibold text-[#252824]">
                    <span>{rev.reviewerName}</span>
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
                    <span className="font-normal text-[#555C54]">
                      · {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[#555C54]">Đã mua: {rev.itemName}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 7. Featured Verified Merchants */}
      {uniqueMerchants.length > 0 && (
        <section className="mercur-container py-10 lg:py-14">
          <h2 className="covie-type-section mb-6 text-[#252824]">
            Cửa hàng &amp; đối tác nổi bật
          </h2>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {uniqueMerchants.map((m) => (
              <Link
                key={m.id}
                href={`/sellers/${m.id}`}
                className="flex items-center justify-between rounded-2xl border border-[#DEDAD1] bg-white px-6 py-5 text-[15px] font-semibold text-[#252824] transition-colors duration-150 hover:border-[#047857]/45 hover:bg-[#E6F3EB] hover:text-[#065F46]"
              >
                <span>{m.name}</span>
                <ArrowRight className="h-4 w-4 text-[#555C54]" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
