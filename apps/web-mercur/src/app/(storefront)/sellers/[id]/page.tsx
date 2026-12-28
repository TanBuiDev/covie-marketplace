import { CheckCircle2, MapPin, MessageCircle, Phone, ShieldCheck, Star, Store } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ChatStart } from '@/components/chat/chat-links';
import { MerchantFollowButton } from '@/components/engagement/MerchantFollowButton';
import { EnterpriseProductCard } from '@/components/enterprise/EnterpriseProductCard';
import { MoreItems, ShopReviews, ShopTools } from '@/components/enterprise/ShopTools';
import { completionRatePercent } from '@/lib/covie-api';
import { fetchCatalogItems, fetchMerchantItems, fetchMerchantProfile, fetchMerchantProfileResult, fetchMerchantReviews, fetchRatingsForItems, fetchShowcase } from '@/lib/covie-server-api';
import { CatalogReadRecovery, CatalogRecoveryPage } from '@/components/enterprise/CatalogReadRecovery';
import { isPublicBrowseScope } from '@/lib/covie-areas';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { brand, themes, type Shift } from '@/lib/showcase';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const merchant = await fetchMerchantProfile(id);
  return {
    title: merchant?.name || 'Cửa hàng đối tác',
    description: merchant?.description?.slice(0, 160) || undefined,
    alternates: {
      canonical: `/sellers/${encodeURIComponent(id)}`
    }
  };
}

export default async function SellerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const activeArea = await getActiveAreaFromCookies();
  const profile = await fetchMerchantProfileResult(id);
  if (!profile.ok) {
    if (profile.failure.kind === 'not-found') notFound();
    return <CatalogRecoveryPage title="Tạm thời chưa tải được cửa hàng" failure={profile.failure} />;
  }
  const merchant = profile.data;
  const [merchantItems, reviews, show] = await Promise.all([
    fetchMerchantItems(id), fetchMerchantReviews(id), fetchShowcase(id)
  ]);
  // Merchant-scoped listings are authoritative. Only an explicit local area
  // may need branch/distance enrichment; public browse never fetches an
  // unrelated global catalogue. Empty and errors never widen merchant scope.
  const allItemsRes = !isPublicBrowseScope(activeArea) && merchantItems.items.length > 0
    ? await fetchCatalogItems({ limit: 24, lat: activeArea.lat, lng: activeArea.lng })
    : { items: [] };
  const discoveredById = new Map(allItemsRes.items.map(it => [it.id, it]));
  const items = merchantItems.items.map(it => {
    const discovered = discoveredById.get(it.id);
    return {
      ...it,
      resolvedLocation: it.resolvedLocation ?? discovered?.resolvedLocation,
      merchant: it.merchant ?? { id: merchant.id, name: merchant.name, slug: merchant.slug }
    };
  });

  const pool = new Map(
    [
      ...items,
      ...(show?.items || []).map(it => ({
        ...it,
        merchant: { id: merchant.id, name: merchant.name, slug: merchant.slug }
      }))
    ].map(it => [it.id, it])
  );
  const ratingsByItemId = await fetchRatingsForItems(items.map(i => i.id));
  const [, accent, tint] = themes[show?.design.theme || 'jade'];
  const cover = brand(id, merchant.cover?.id),
    logo = brand(id, merchant.logo?.id);
  const stats = show?.replies;
  const shelves = [
    { title: 'Nổi bật', items: show?.design.featured || [] },
    ...(show?.design.collections || [])
  ].filter(s => s.items.length);
  const grid = (ids: string[]) => (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
      {ids.map(key => {
        const it = pool.get(key);
        return it ? (
          <EnterpriseProductCard
            key={key}
            item={it}
            rating={ratingsByItemId[key]}
            hideMerchantName
          />
        ) : null;
      })}
    </div>
  );
  const compRate = completionRatePercent(merchant.reputation?.completionRateBasisPoints);

  return (
    <main
      id="main-content"
      className="mercur-container py-8"
    >
      <nav
        aria-label="Breadcrumb"
        className="mb-5 flex items-center gap-2 text-[13px] text-[#555C54]"
      >
        <Link
          href="/"
          className="hover:text-[#252824]"
        >
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">{merchant.name}</span>
      </nav>

      <section className="overflow-hidden rounded-3xl border border-[#DEDAD1] bg-[#FAF8F4]">
        <div
          className="relative h-36 bg-cover bg-center md:h-60"
          role="img"
          aria-label={'Ảnh bìa ' + merchant.name}
          style={{ backgroundColor: accent, backgroundImage: cover ? 'url(' + cover + ')' : undefined }}
        >
          {!cover && (
            <svg
              aria-hidden="true"
              viewBox="0 0 1200 260"
              preserveAspectRatio="xMidYMid slice"
              className="h-full w-full"
            >
              <circle
                cx="915"
                cy="114"
                r="86"
                fill="#ffd991"
              />
              <path
                d="M0 10Q330 265 680 117T1200 165V260H0Z"
                fill={tint}
                opacity=".18"
              />
              <path
                d="M0 170Q240 15 605 178T1200 80V260H0Z"
                fill={accent}
              />
              {Array.from({ length: 18 }, (_, i) => (
                <path
                  key={i}
                  d="M-60 110 Q250 -20 580 140 T1270 20"
                  transform={'translate(0 ' + i * 10 + ')'}
                  stroke={tint}
                  opacity=".4"
                  fill="none"
                />
              ))}
            </svg>
          )}
        </div>
        <div className="relative flex flex-col justify-between gap-5 p-5 sm:p-8 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-col items-start gap-4 sm:flex-row">
            <div
              role="img"
              aria-label={'Logo ' + merchant.name}
              className="-mt-16 flex size-24 shrink-0 items-center justify-center rounded-3xl border-4 border-white bg-cover bg-center text-white shadow-md md:size-32"
              style={{ backgroundColor: accent, backgroundImage: logo ? 'url(' + logo + ')' : undefined }}
            >
              {!logo && (
                <Store
                  size={40}
                  aria-hidden="true"
                />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="break-words text-[28px] font-bold tracking-[-0.025em] text-[#252824]">
                  {merchant.name}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#047857]">
                  <ShieldCheck
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  Đối tác xác minh
                </span>
              </div>
              {merchant.description && (
                <p className="mt-2 max-w-[640px] whitespace-pre-line break-words text-[14px] leading-relaxed text-[#555C54]">
                  {merchant.description}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[13px] text-[#555C54]">
                {merchant.locations?.[0] && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin
                      className="h-4 w-4 text-[#047857]"
                      aria-hidden="true"
                    />
                    {merchant.locations[0].name} — {merchant.locations[0].addressText}
                  </span>
                )}
                {compRate !== null && merchant.reputation && merchant.reputation.eligibleOrders > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#252824]">
                    <CheckCircle2
                      className="h-4 w-4 text-[#16A34A]"
                      aria-hidden="true"
                    />
                    Hoàn tất {compRate}% ({merchant.reputation.completedOrders}/
                    {merchant.reputation.eligibleOrders} đơn)
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-semibold text-[#252824]">
                  {reviews.failure ? <span className="font-normal text-[#555C54]">Tạm thời chưa tải được đánh giá</span> : reviews.reviewCount > 0 ? (
                    <>
                      <Star
                        className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]"
                        aria-hidden="true"
                      />
                      <span>
                        {reviews.averageRating.toFixed(1)} ({reviews.reviewCount} đánh giá)
                      </span>
                    </>
                  ) : (
                    <span className="font-normal text-[#555C54]">Chưa có đánh giá</span>
                  )}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <ShopTools
                  id={merchant.id}
                  name={merchant.name}
                />
                <MerchantFollowButton
                  merchantId={merchant.id}
                  merchantName={merchant.name}
                />
                <ChatStart
                  topic="STORE"
                  subjectId={merchant.id}
                />
              </div>
            </div>
          </div>

          {merchant.contacts && merchant.contacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {merchant.contacts.map(c => {
                if (!c.value) return null;
                const isUrl = c.value.startsWith('http');
                const label =
                  c.type === 'ZALO_LINK' ? 'Nhắn Zalo' : c.type === 'MESSENGER_LINK' ? 'Messenger' : c.value;
                return isUrl ? (
                  <a
                    key={c.id}
                    href={c.value}
                    target="_blank"
                    rel="noreferrer"
                    className="shadow-xs inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#252824] ring-1 ring-[#797F75]/60 transition-colors duration-150 hover:bg-[#047857] hover:text-white hover:ring-[#047857]"
                  >
                    <MessageCircle
                      className="h-4 w-4"
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </a>
                ) : (
                  <a
                    key={c.id}
                    href={`tel:${c.value.replace(/\s+/g, '')}`}
                    className="shadow-xs inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#252824] ring-1 ring-[#797F75]/60 transition-colors duration-150 hover:bg-[#047857] hover:text-white hover:ring-[#047857]"
                  >
                    <Phone
                      className="h-4 w-4"
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {stats && (
        <div
          className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-5 py-4 text-sm"
          style={{ backgroundColor: tint, color: accent }}
        >
          <strong>Phản hồi tin nhắn · 30 ngày qua</strong>
          {stats.conversations ? (
            <>
              <span>
                {Math.round((100 * stats.replied) / stats.conversations)}% ({stats.replied}/
                {stats.conversations} hội thoại mới)
              </span>
              {stats.averageMinutes != null && (
                <span>
                  Trung bình {stats.averageMinutes < 1 ? 'dưới 1' : stats.averageMinutes} phút đến phản hồi
                  đầu tiên
                </span>
              )}
            </>
          ) : (
            <span>Chưa có hội thoại mới</span>
          )}
        </div>
      )}
      <nav
        aria-label="Trong cửa hàng"
        className="mt-5 flex flex-wrap gap-2 text-sm font-semibold"
        style={{ color: accent }}
      >
        {[
          ['deals','Ưu đãi cửa hàng'],
          ...shelves.map((s, i) => ['bo-' + i, s.title]),
          ['catalog', 'Tất cả mặt hàng'],
          ['branches', 'Chi nhánh & giờ mở cửa'],
          ['reviews', 'Đánh giá']
        ].map(([key, title]) => (
          <a
            key={key}
            href={key==='deals'?'/deals?merchantId='+merchant.id:'#' + key}
            className="max-w-full break-words rounded-full border px-4 py-2 hover:underline"
          >
            {title}
          </a>
        ))}
      </nav>
      {shelves.map((s, i) => (
        <section
          className="mt-10 scroll-mt-32"
          id={'bo-' + i}
          key={i}
        >
          <h2
            className="mb-4 break-words text-2xl font-bold"
            style={{ color: accent }}
          >
            {s.title}
          </h2>
          {grid(s.items)}
        </section>
      ))}
      <section
        id="catalog"
        className="mt-10 scroll-mt-32"
      >
        <h2 className="mb-4 text-2xl font-bold">Đang mở bán</h2>
        {merchantItems.failure ? <CatalogReadRecovery failure={merchantItems.failure} title="Tạm thời chưa tải được mặt hàng của cửa hàng" /> : items.length ? (
          <>{grid(items.map(it => it.id))}<MoreItems merchant={{id:merchant.id,name:merchant.name,slug:merchant.slug}} initial={merchantItems.nextCursor}/></>
        ) : (
          <p>Cửa hàng hiện chưa có mục niêm yết công khai nào.</p>
        )}
      </section>
      <section
        id="branches"
        className="mt-12 scroll-mt-32 border-t pt-8"
      >
        <h2 className="mb-4 text-2xl font-bold">Chi nhánh & giờ mở cửa</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {merchant.locations?.map(l => (
            <article
              key={l.id}
              className="space-y-2 rounded-2xl border bg-white p-5 text-sm text-stone-900"
            >
              <h3 className="flex items-center gap-2 text-base font-bold">
                <MapPin
                  size={18}
                  color={accent}
                />
                {l.name}
              </h3>
              <p>{l.addressText}</p>
              <BranchHours hours={show?.hours.filter(h => h.location === l.id) || []} />
            </article>
          ))}
          {!merchant.locations?.length && <p>Chưa có chi nhánh đang hoạt động.</p>}
        </div>
      </section>
      <section
        id="reviews"
        className="mt-12 scroll-mt-32 border-t pt-8"
      >
        <h2 className="mb-5 text-2xl font-bold">
          Đánh giá về {merchant.name}{!reviews.failure && ` (${reviews.reviewCount})`}
        </h2>
        {reviews.failure ? <CatalogReadRecovery failure={reviews.failure} title="Tạm thời chưa tải được đánh giá" /> : <ShopReviews
          id={merchant.id}
          items={reviews.items}
          nextCursor={reviews.nextCursor}
        />}
      </section>
    </main>
  );
}
function BranchHours({ hours }: { hours: Shift[] }) {
  if (!hours.length) return <p className="text-stone-500">Chưa công bố giờ mở cửa</p>;
  const now = new Date(new Date().getTime() + 7 * 3600000);
  const day = now.getUTCDay() || 7,
    hm = now.toISOString().slice(11, 16);
  const overrides = hours.filter(h => h.todayOverride);
  const shifts = (d: number) => hours.filter(h => !h.todayOverride && h.weekday === d);
  const today = overrides.length ? overrides : shifts(day);
  const label = (list: Shift[]) =>
    list
      .filter(h => h.opens && h.closes)
      .map(h => h.opens!.slice(0, 5) + ' – ' + h.closes!.slice(0, 5))
      .join(', ') || 'Nghỉ';
  const open = today.some(h => h.opens && h.closes && hm >= h.opens.slice(0, 5) && hm < h.closes.slice(0, 5));
  return (
    <details>
      <summary className="cursor-pointer py-2">
        <strong className={open ? 'text-emerald-700' : 'text-stone-600'}>
          {open ? 'Đang mở cửa' : 'Đang đóng cửa'}
        </strong>{' '}
        · Hôm nay {label(today)}
      </summary>
      <p className="text-xs text-stone-500">Lịch hằng tuần · Giờ Việt Nam</p>
      {[1, 2, 3, 4, 5, 6, 7].map(n => (
        <div
          key={n}
          className="flex justify-between gap-2 border-b py-2"
        >
          <span>{n === 7 ? 'Chủ nhật' : 'Thứ ' + (n + 1)}</span>
          <span>{label(shifts(n))}</span>
        </div>
      ))}
    </details>
  );
}
