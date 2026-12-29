import { CATALOG_PAGE_SIZE, catalogPageHref, needsCatalogRedirect, requestedCatalogPage } from '@/lib/catalog-pagination';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { CovieCategory, DiscoverQuery, resolveCatalogSort, getCanonicalRootCategories } from '@/lib/covie-api';
import { fetchCatalogItemsForCategory, fetchCategoriesWithChildren, fetchCategoryTree, fetchRatingsForItems } from '@/lib/covie-server-api';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { isPublicBrowseScope } from '@/lib/covie-areas';
import { CatalogRecoveryPage } from '@/components/enterprise/CatalogReadRecovery';
import { CatalogListingClient } from '@/components/enterprise/CatalogListingClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const allCategories = await fetchCategoriesWithChildren();
  const matched = findCategoryBySlug(allCategories, slug);
  return {
    title: matched?.name || 'Danh mục sản phẩm',
    description: matched
      ? `Khám phá ${matched.name} từ các cửa hàng gần bạn trên CoVie.`
      : undefined,
    alternates: {
      canonical: `/categories/${encodeURIComponent(slug)}`,
    },
  };
}

function findCategoryBySlug(categories: CovieCategory[], slug: string): CovieCategory | null {
  for (const cat of categories) {
    if (cat.slug === slug || cat.id === slug) return cat;
    if (cat.children) {
      for (const child of cat.children) {
        if (child.slug === slug || child.id === slug) return child;
      }
    }
  }
  return null;
}

export default async function CategorySlugPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const pick = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };

  const taxonomy = await fetchCategoryTree();
  if (!taxonomy.ok) return <CatalogRecoveryPage title="Tạm thời chưa tải được danh mục" failure={taxonomy.failure} />;
  const allCategories = taxonomy.data;
  const matched = findCategoryBySlug(allCategories, slug);

  // Unknown category slug returns a genuine 404 instead of leaking unrelated items
  if (!matched) {
    notFound();
  }

  const q = pick('q')?.trim() || undefined;
  const page = requestedCatalogPage(pick('page'));
  const type = pick('type') as DiscoverQuery['type'] | undefined;
  const listingKind = pick('listingKind') as DiscoverQuery['listingKind'] | undefined;
  const minPriceRaw = pick('minPrice');
  const maxPriceRaw = pick('maxPrice');
  const pickup = pick('pickup') === 'true';
  const openNow = pick('openNow') === 'true';

  const parsedMin = minPriceRaw && Number(minPriceRaw) >= 0 ? Number(minPriceRaw) : undefined;
  const parsedMax = maxPriceRaw && Number(maxPriceRaw) >= 0 ? Number(maxPriceRaw) : undefined;
  const priceInvalid = parsedMin != null && parsedMax != null && parsedMin > parsedMax;

  const activeArea = await getActiveAreaFromCookies();
  const sort = resolveCatalogSort(pick('sort'), q, isPublicBrowseScope(activeArea));
  // Strictly fetch items belonging to this category (or its own valid child subcategories) — ZERO cross-category leakage
  const catalogRes = priceInvalid
    ? { items: [], hasMore: false, nextCursor: null, unavailable: false, failure: undefined, pagination: undefined }
    : await fetchCatalogItemsForCategory(matched, {
        q,
        type,
        listingKind,
        sort,
        discoveryAsOf: sort === 'DISCOVERY' ? pick('discoveryAsOf') : undefined,
        page,
        minPrice: parsedMin,
        maxPrice: parsedMax,
        pickup: pickup || undefined,
        openNow: openNow || undefined,
        lat: activeArea.lat,
        lng: activeArea.lng,
        limit: CATALOG_PAGE_SIZE,
      });

  const displayedPage = catalogRes.pagination?.pageNumber ?? (priceInvalid ? 1 : page);
  if (!catalogRes.unavailable && needsCatalogRedirect(sp, displayedPage)) {
    redirect(catalogPageHref(`/categories/${encodeURIComponent(slug)}`, sp, displayedPage));
  }

  const ratingsByItemId = await fetchRatingsForItems(catalogRes.items.map((i) => i.id));
  const canonicalCategories = getCanonicalRootCategories(allCategories);

  return (
    <Suspense fallback={<div className="mercur-container py-12 text-[#555C54]">Đang tải danh mục...</div>}>
      <CatalogListingClient
        heading={matched.name}
        breadcrumbLabel={matched.name}
        activeCategorySlug={slug}
        items={catalogRes.items}
        pagination={catalogRes.pagination}
        unavailable={catalogRes.unavailable}
        failure={catalogRes.failure}
        ratingsByItemId={ratingsByItemId}
        categories={canonicalCategories}
        childCategories={matched.children}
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
