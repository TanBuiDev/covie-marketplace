import { CATALOG_PAGE_SIZE, catalogPageHref, needsCatalogRedirect, requestedCatalogPage } from '@/lib/catalog-pagination';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { DiscoverQuery, getCanonicalRootCategories } from '@/lib/covie-api';
import { fetchCatalogItems, fetchCategoriesWithChildren, fetchRatingsForItems } from '@/lib/covie-server-api';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { isPublicBrowseScope } from '@/lib/covie-areas';
import { CatalogListingClient } from '@/components/enterprise/CatalogListingClient';

export const dynamic = 'force-dynamic';

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pick = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };

  const q = pick('q');
  const page = requestedCatalogPage(pick('page'));
  const type = pick('type') as DiscoverQuery['type'] | undefined;
  const listingKind = pick('listingKind') as DiscoverQuery['listingKind'] | undefined;
  const sort = pick('sort') as DiscoverQuery['sort'] | undefined;
  const minPriceRaw = pick('minPrice');
  const maxPriceRaw = pick('maxPrice');
  const pickup = pick('pickup') === 'true';
  const openNow = pick('openNow') === 'true';

  const parsedMin = minPriceRaw && Number(minPriceRaw) >= 0 ? Number(minPriceRaw) : undefined;
  const parsedMax = maxPriceRaw && Number(maxPriceRaw) >= 0 ? Number(maxPriceRaw) : undefined;
  const priceInvalid = parsedMin != null && parsedMax != null && parsedMin > parsedMax;

  const activeArea = await getActiveAreaFromCookies();
  const [allCategories, catalogRes] = await Promise.all([
    fetchCategoriesWithChildren(),
    priceInvalid
      ? Promise.resolve({ items: [], hasMore: false, nextCursor: null, unavailable: false, failure: undefined, pagination: undefined })
      : fetchCatalogItems({
          q,
          type,
          listingKind,
          sort: sort || (isPublicBrowseScope(activeArea) && !q ? 'NEWEST' : undefined),
          page,
          minPrice: parsedMin,
          maxPrice: parsedMax,
          pickup: pickup || undefined,
          openNow: openNow || undefined,
          lat: activeArea.lat,
          lng: activeArea.lng,
          limit: CATALOG_PAGE_SIZE,
        }),
  ]);

  const displayedPage = catalogRes.pagination?.pageNumber ?? (priceInvalid ? 1 : page);
  if (!catalogRes.unavailable && needsCatalogRedirect(sp, displayedPage)) {
    redirect(catalogPageHref('/categories', sp, displayedPage));
  }

  const ratingsByItemId = await fetchRatingsForItems(catalogRes.items.map((i) => i.id));
  const categories = getCanonicalRootCategories(allCategories);

  const heading =
    listingKind === 'RESALE'
      ? 'Đồ thanh lý chọn lọc'
      : type === 'SERVICE'
      ? 'Dịch vụ tận nơi'
      : type === 'PRODUCT' && listingKind === 'STANDARD'
      ? 'Thực phẩm tươi mỗi ngày'
      : type === 'PRODUCT'
      ? 'Sản phẩm & Thực phẩm'
      : q
      ? `Tìm kiếm: ${q}`
      : 'Tất cả sản phẩm & dịch vụ';

  return (
    <Suspense fallback={<div className="mercur-container py-12 text-[#555C54]">Đang tải danh mục...</div>}>
      <CatalogListingClient
        heading={heading}
        items={catalogRes.items}
        pagination={catalogRes.pagination}
        unavailable={catalogRes.unavailable}
        failure={catalogRes.failure}
        ratingsByItemId={ratingsByItemId}
        categories={categories}
        priceRangeError={
          priceInvalid ? 'Giá tối thiểu đang lớn hơn giá tối đa. Vui lòng điều chỉnh khoảng giá.' : undefined
        }
        initialFilters={{
          q,
          type,
          listingKind,
          sort,
          minPrice: minPriceRaw,
          maxPrice: maxPriceRaw,
          pickup,
          openNow,
        }}
      />
    </Suspense>
  );
}
