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
import {
  fetchCatalogItems,
  fetchCategoriesWithChildren,
  fetchItemReviews,
  getCanonicalRootCategories,
  ItemRatingSummary,
  resolveCategoryVisual,
} from '@/lib/covie-api';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { CategoryCarousel } from '@/components/enterprise/CategoryCarousel';
import { EnterpriseProductCard } from '@/components/enterprise/EnterpriseProductCard';

export const dynamic = 'force-dynamic';

const SHOP_BY_NEED = [
  {
    title: 'Thực phẩm tươi mỗi ngày',
    subtitle: 'Rau củ theo mùa, trái cây và đặc sản địa phương giao tận cửa.',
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
  const [allCategories, catalogRes] = await Promise.all([
    fetchCategoriesWithChildren(),
    fetchCatalogItems({ limit: 12, lat: activeArea.lat, lng: activeArea.lng }),
  ]);

  const items = catalogRes.items;
  const canonicalCategories = getCanonicalRootCategories(allCategories);

  // Fetch real verified reviews for every live item shown on Home
  const reviewBatches = await Promise.all(
    items.map(async (item) => ({
      item,
      reviews: await fetchItemReviews(item.id),
    }))
  );

  const ratingsByItemId: Record<string, ItemRatingSummary> = {};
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
    ratingsByItemId[entry.item.id] = {
      averageRating: entry.reviews.averageRating,
      reviewCount: entry.reviews.reviewCount,
    };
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

  // Deduplicated photo-backed leaf categories for Shop by Category rail (zero repeated or blank placeholder tiles)
  const seenPhotoSrcs = new Set<string>();
  const categoryTiles = canonicalCategories
    .flatMap((c) => (c.children && c.children.length > 0 ? c.children : [c]))
    .filter((cat) => {
      if (cat.slug === 'do-an-tuoi-song-so-che') return false;
      const visual = resolveCategoryVisual(cat.slug, cat.catalogType);
      if (visual.type !== 'photo') return false;
      if (seenPhotoSrcs.has(visual.src)) return false;
      seenPhotoSrcs.add(visual.src);
      return true;
    });

  const avgRatingOverall =
    allVerifiedReviews.length > 0
      ? (
          allVerifiedReviews.reduce((sum, r) => sum + r.rating, 0) /
          allVerifiedReviews.length
        ).toFixed(1)
      : null;

  return (
    <main id="main-content" className="bg-white">
      {/* 1. CoVie Deep Emerald -> Warm Sunlight Hero Banner (exact Mercur 400px / 36px / 232px proportions) */}
      <section className="relative overflow-hidden covie-hero-gradient" data-testid="home-hero">
        {/* Desktop right-stage hero visual: object-contain flush full-height with seamless edge feather so all 4 objects are 100% uncropped with zero box edges */}
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[58%] items-center justify-end lg:flex xl:w-[55%]">
          <img
            src="/studio/hero-marketplace-emerald.jpg"
            alt=""
            aria-hidden="true"
            data-testid="hero-desktop-img"
            className="h-full w-auto max-w-full object-contain object-right"
            style={{
              maskImage:
                'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 18%, black 38%, black 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 18%, black 38%, black 100%)',
            }}
          />
        </div>

        {/* Mobile/Tablet compact atmospheric backdrop accent so categories appear cleanly in the first mobile viewport */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-[55%] opacity-30 sm:w-[48%] sm:opacity-45 lg:hidden">
          <img
            src="/studio/hero-marketplace-emerald.jpg"
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover object-right"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, black 55%, black 100%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 55%, black 100%)',
            }}
          />
        </div>

        <div className="mercur-container relative z-10 grid grid-cols-1 items-center py-6 sm:py-8 lg:min-h-[400px] lg:grid-cols-12 lg:py-0">
          <div className="max-w-[576px] lg:col-span-6 lg:py-10">
            <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-medium text-white backdrop-blur-xs lg:mb-3">
              <MapPin className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
              <span>Đang khám phá quanh {activeArea.label}</span>
            </div>
            <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.025em] text-white sm:text-[34px] lg:text-[36px] lg:leading-[1.08]">
              Sản phẩm &amp; dịch vụ tin cậy, đúng giá khu vực.
            </h1>
            <p className="mt-2.5 max-w-[490px] text-[14px] leading-relaxed text-white/90 sm:text-[15px] lg:mt-3.5 lg:text-[16px]">
              Khám phá thực phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng đã xác minh ngay gần bạn.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5 lg:mt-6">
              <Link
                href="/categories"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-[#0F172A] shadow-sm transition-colors duration-150 hover:bg-[#ECFDF5] hover:text-[#047857] lg:px-6"
              >
                <span>Khám phá ngay</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/needs"
                className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-semibold text-white/95 underline decoration-white/45 underline-offset-4 transition-colors duration-150 hover:text-white hover:decoration-white"
              >
                <span>Đăng nhu cầu tìm mua</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 4-Item Trust Strip */}
      <section className="border-b border-[#E2E8F0] bg-white">
        <div className="mercur-container grid grid-cols-2 gap-x-4 gap-y-2.5 py-3.5 text-[13px] leading-5 font-medium text-[#475569] sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-10 sm:gap-y-4 sm:py-5 sm:text-[14px]">
          <div className="flex items-center gap-2.5">
            <Truck className="h-5 w-5 text-[#059669]" strokeWidth={1.75} aria-hidden="true" />
            <span>Giao nhanh trong khu vực</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#059669]" strokeWidth={1.75} aria-hidden="true" />
            <span>Bảo đảm &amp; đổi trả minh bạch</span>
          </div>
          <div className="flex items-center gap-2.5">
            <BadgeCheck className="h-5 w-5 text-[#059669]" strokeWidth={1.75} aria-hidden="true" />
            <span>Cửa hàng đã xác minh</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-[#059669]" strokeWidth={1.75} aria-hidden="true" />
            <span>Thanh toán an toàn</span>
          </div>
        </div>
      </section>

      {/* 3. Shop by Category Rail (Canonical taxonomy only) */}
      <CategoryCarousel title="Khám phá theo danh mục" categories={categoryTiles.slice(0, 12)} />

      {/* 4. Shop by Need 3-Column Editorial Cards (aligned directly in Mercur section rhythm) */}
      <section className="mercur-container py-10 lg:py-14">
        <h2 className="mb-6 text-[24px] leading-[32px] font-bold tracking-[-0.025em] text-[#191A20] sm:text-[28px] sm:leading-[34px]">
          Mua theo nhu cầu
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {SHOP_BY_NEED.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group relative flex aspect-[4/4.4] w-full flex-col justify-end overflow-hidden rounded-[22px] bg-[#111827] p-7 text-white"
            >
              <img
                src={card.image}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="relative z-10">
                <h3 className="text-[22px] font-bold tracking-[-0.02em] text-white">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-[14px] leading-snug text-white/85">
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
      <section className="mercur-container py-10 lg:py-14">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[24px] leading-[32px] font-bold tracking-[-0.025em] text-[#191A20] sm:text-[28px] sm:leading-[34px]">
              Nổi bật gần bạn
            </h2>
            <p className="mt-1 text-[14px] leading-5 text-[#545862]">
              Mặt hàng và gói dịch vụ đang mở bán trực tiếp trong khu vực của bạn.
            </p>
          </div>
          <Link
            href="/categories"
            className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#047857] transition-colors duration-150 hover:text-[#065F46]"
          >
            <span>Xem tất cả ({items.length})</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {items.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <EnterpriseProductCard
                key={item.id}
                item={item}
                rating={ratingsByItemId[item.id]}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F8F9FB] p-10 text-center text-[14px] text-[#6B7280]">
            Chưa tìm thấy mặt hàng trong bán kính hiện tại.
          </div>
        )}
      </section>

      {/* 6. Verified Customer Reviews */}
      {allVerifiedReviews.length > 0 && (
        <section className="mercur-container py-10 lg:py-14">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="text-[24px] leading-[32px] font-bold tracking-[-0.025em] text-[#191A20] sm:text-[28px] sm:leading-[34px]">
              Khách hàng đánh giá
            </h2>
            {avgRatingOverall && (
              <div className="flex items-center gap-2 text-[14px]">
                <span className="text-[18px] font-extrabold text-[#111827]">
                  {avgRatingOverall}
                </span>
                <div className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" />
                  ))}
                </div>
                <span className="text-[#6B7280]">
                  trên 5 · {allVerifiedReviews.length} đánh giá đã xác minh
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {allVerifiedReviews.slice(0, 4).map((rev) => (
              <Link
                key={rev.id}
                href={`/products/${rev.itemId}`}
                className="flex flex-col justify-between rounded-[20px] bg-[#F8F9FB] p-6 transition-colors duration-150 hover:bg-[#F1F3F7]"
              >
                <div>
                  <div className="mb-3 flex items-center gap-0.5" aria-label={`${rev.rating} trên 5 sao`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        aria-hidden="true"
                        className={`h-4 w-4 ${
                          n <= rev.rating
                            ? 'fill-[#F59E0B] text-[#F59E0B]'
                            : 'fill-[#E5E7EB] text-[#E5E7EB]'
                        }`}
                      />
                    ))}
                  </div>
                  <h3 className="text-[15px] font-bold text-[#111827]">{rev.itemName}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#4B5563]">
                    “{rev.comment}”
                  </p>
                </div>

                <div className="mt-5 border-t border-[#ECEEF2] pt-3.5 text-[12px]">
                  <div className="flex items-center gap-1.5 font-semibold text-[#111827]">
                    <span>{rev.reviewerName}</span>
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
                    <span className="font-normal text-[#6B7280]">
                      · {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[#6B7280]">Đã mua: {rev.itemName}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 7. Featured Verified Merchants */}
      {uniqueMerchants.length > 0 && (
        <section className="mercur-container py-10 lg:py-14">
          <h2 className="mb-6 text-[24px] leading-[32px] font-bold tracking-[-0.025em] text-[#191A20] sm:text-[28px] sm:leading-[34px]">
            Cửa hàng &amp; đối tác nổi bật
          </h2>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {uniqueMerchants.map((m) => (
              <Link
                key={m.id}
                href={`/sellers/${m.id}`}
                className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-6 py-5 text-[15px] font-semibold text-[#0F172A] transition-colors duration-150 hover:border-[#6EE7B7] hover:bg-[#ECFDF5] hover:text-[#047857]"
              >
                <span>{m.name}</span>
                <ArrowRight className="h-4 w-4 text-[#475569]" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
