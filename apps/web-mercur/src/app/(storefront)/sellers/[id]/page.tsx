import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  Store,
} from 'lucide-react';
import {
  completionRatePercent,
  fetchCatalogItems,
  fetchMerchantItems,
  fetchMerchantProfile,
  fetchMerchantReviews,
  fetchRatingsForItems,
} from '@/lib/covie-api';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { EnterpriseProductCard } from '@/components/enterprise/EnterpriseProductCard';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const merchant = await fetchMerchantProfile(id);
  return {
    title: merchant?.name || 'Cửa hàng đối tác',
    description: merchant?.description?.slice(0, 160) || undefined,
    alternates: {
      canonical: `/sellers/${encodeURIComponent(id)}`,
    },
  };
}

export default async function SellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const activeArea = await getActiveAreaFromCookies();
  const [merchant, merchantItems, reviews, allItemsRes] = await Promise.all([
    fetchMerchantProfile(id),
    fetchMerchantItems(id),
    fetchMerchantReviews(id),
    fetchCatalogItems({ limit: 24, lat: activeArea.lat, lng: activeArea.lng }),
  ]);

  if (!merchant) {
    notFound();
  }

  const rawItems =
    merchantItems.length > 0
      ? merchantItems
      : allItemsRes.items.filter((i) => i.merchant?.id === merchant.id);

  // Enrich with resolved location from discovery list when omitted on merchant-scoped endpoint
  const discoveredById = new Map(allItemsRes.items.map((it) => [it.id, it]));
  const items = rawItems.map((it) => {
    const discovered = discoveredById.get(it.id);
    return {
      ...it,
      resolvedLocation: it.resolvedLocation ?? discovered?.resolvedLocation,
      merchant: it.merchant ?? { id: merchant.id, name: merchant.name, slug: merchant.slug },
    };
  });

  const ratingsByItemId = await fetchRatingsForItems(items.map((i) => i.id));
  const compRate = completionRatePercent(merchant.reputation?.completionRateBasisPoints);

  return (
    <main id="main-content" className="mercur-container py-8">
      <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-[13px] text-[#555C54]">
        <Link href="/" className="hover:text-[#252824]">
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">{merchant.name}</span>
      </nav>

      {/* Merchant Header Card */}
      <section className="rounded-[24px] border border-[#DEDAD1] bg-[#FAF8F4] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#047857] text-white shadow-sm">
              <Store className="h-8 w-8" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[26px] font-bold tracking-[-0.025em] text-[#252824]">
                  {merchant.name}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#047857]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Đối tác xác minh
                </span>
              </div>
              {merchant.description && (
                <p className="mt-2 max-w-[640px] text-[14px] leading-relaxed text-[#555C54]">
                  {merchant.description}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[13px] text-[#555C54]">
                {merchant.locations?.[0] && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                    {merchant.locations[0].name} — {merchant.locations[0].addressText}
                  </span>
                )}
                {compRate !== null && merchant.reputation && merchant.reputation.eligibleOrders > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#252824]">
                    <CheckCircle2 className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                    Hoàn tất {compRate}% ({merchant.reputation.completedOrders}/
                    {merchant.reputation.eligibleOrders} đơn)
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-semibold text-[#252824]">
                  {reviews.reviewCount > 0 ? (
                    <>
                      <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                      <span>
                        {reviews.averageRating.toFixed(1)} ({reviews.reviewCount} đánh giá)
                      </span>
                    </>
                  ) : (
                    <span className="font-normal text-[#555C54]">Chưa có đánh giá</span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {merchant.contacts && merchant.contacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {merchant.contacts.map((c) => {
                const isUrl = c.value.startsWith('http');
                const label =
                  c.type === 'ZALO_LINK'
                    ? 'Nhắn Zalo'
                    : c.type === 'MESSENGER_LINK'
                    ? 'Messenger'
                    : c.value;
                return isUrl ? (
                  <a
                    key={c.id}
                    href={c.value}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#252824] shadow-xs ring-1 ring-[#797F75]/60 transition-colors duration-150 hover:bg-[#047857] hover:text-white hover:ring-[#047857]"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </a>
                ) : (
                  <a
                    key={c.id}
                    href={`tel:${c.value.replace(/\s+/g, '')}`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#252824] shadow-xs ring-1 ring-[#797F75]/60 transition-colors duration-150 hover:bg-[#047857] hover:text-white hover:ring-[#047857]"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Merchant Catalog Items — hideMerchantName prevents repeating shop name twice per card */}
      <section className="mt-10">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[#252824]">
            Đang mở bán ({items.length} kết quả)
          </h2>
        </div>

        {items.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((it) => (
              <EnterpriseProductCard
                key={it.id}
                item={it}
                rating={ratingsByItemId[it.id]}
                hideMerchantName
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#FAF8F4] p-10 text-center text-[14px] text-[#555C54]">
            Cửa hàng hiện chưa có mục niêm yết công khai nào.
          </div>
        )}
      </section>

      {reviews.items.length > 0 && (
        <section className="mt-14 border-t border-[#DEDAD1] pt-10">
          <h2 className="mb-5 text-[22px] font-bold text-[#252824]">
            Đánh giá về {merchant.name} ({reviews.reviewCount})
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {reviews.items.map((rev) => (
              <div key={rev.id} className="rounded-2xl bg-[#FAF8F4] p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-bold text-[#252824]">
                    {rev.reviewer?.displayName || 'Khách hàng CoVie'}
                  </span>
                  <span className="text-[12px] text-[#555C54]">
                    {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                </div>
                <p className="mt-2 text-[14px] text-[#555C54]">{rev.comment}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
