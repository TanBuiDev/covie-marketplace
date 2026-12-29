import type { Metadata } from 'next';
import { getCatalogDescriptionFacts } from '@/lib/covie/catalog-description-facts';
import { notFound } from 'next/navigation';
import { fetchCatalogItemDetailResult, fetchSuggestions, fetchItemReviews, fetchRatingsForItems } from '@/lib/covie-server-api';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { CatalogRecoveryPage } from '@/components/enterprise/CatalogReadRecovery';
import { ProductDetailClient } from '@/components/enterprise/ProductDetailClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const [{ id }, sp, area] = await Promise.all([params, searchParams, getActiveAreaFromCookies()]);
  const detail = await fetchCatalogItemDetailResult(id, area.lat, area.lng, Array.isArray(sp.location) ? sp.location[0] : sp.location);
  const item = detail.ok ? detail.data : null;
  return {
    title: item?.name || 'Chi tiết mặt hàng',
    description: item?.description?.slice(0, 160) || undefined,
    alternates: {
      canonical: `/products/${encodeURIComponent(id)}`,
    },
  };
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const variantParam = Array.isArray(sp.variant) ? sp.variant[0] : sp.variant;
  const locationParam = Array.isArray(sp.location) ? sp.location[0] : sp.location;

  const activeArea = await getActiveAreaFromCookies();
  const detail = await fetchCatalogItemDetailResult(id, activeArea.lat, activeArea.lng, locationParam);
  if (!detail.ok) {
    if (detail.failure.kind === 'not-found') notFound();
    return <CatalogRecoveryPage title="Tạm thời chưa tải được sản phẩm" failure={detail.failure} />;
  }
  const item = detail.data;
  const [reviews, relatedRes] = await Promise.all([fetchItemReviews(id), fetchSuggestions(id)]);

  const ratingsByItemId = await fetchRatingsForItems(
    relatedRes.filter((r) => r.id !== item.id).map((r) => r.id)
  );

  return (
    <ProductDetailClient
      key={JSON.stringify([item.id, locationParam ?? '', variantParam ?? ''])}
      requestedLocationId={locationParam}
      item={item}
      descriptionFacts={getCatalogDescriptionFacts(item)}
      reviews={reviews}
      relatedItems={relatedRes}
      ratingsByItemId={ratingsByItemId}
      initialVariantId={variantParam}
    />
  );
}
