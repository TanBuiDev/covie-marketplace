import type { Metadata } from 'next';
import { getCatalogDescriptionFacts } from '@/lib/covie/catalog-description-facts';
import { notFound } from 'next/navigation';
import {
  fetchCatalogItemDetail,
  fetchSuggestions,
  fetchItemReviews,
  fetchRatingsForItems,
} from '@/lib/covie-api';
import { getCatalogExampleReviews } from '@/lib/catalog-example-reviews';
import { getActiveAreaFromCookies } from '@/lib/covie-server-area';
import { ProductDetailClient } from '@/components/enterprise/ProductDetailClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const item = await fetchCatalogItemDetail(id);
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

  const activeArea = await getActiveAreaFromCookies();
  const [item, reviews, relatedRes] = await Promise.all([
    fetchCatalogItemDetail(id, activeArea.lat, activeArea.lng, typeof sp.location==="string" ? sp.location : undefined),
    fetchItemReviews(id),
    fetchSuggestions(id),
  ]);

  if (!item) {
    notFound();
  }

  const ratingsByItemId = await fetchRatingsForItems(
    relatedRes.filter((r) => r.id !== item.id).map((r) => r.id)
  );

  return (
    <ProductDetailClient
      item={item}
      descriptionFacts={getCatalogDescriptionFacts(item)}
      reviews={reviews}
      exampleReviews={getCatalogExampleReviews(item.id)}
      relatedItems={relatedRes}
      ratingsByItemId={ratingsByItemId}
      initialVariantId={variantParam}
    />
  );
}
