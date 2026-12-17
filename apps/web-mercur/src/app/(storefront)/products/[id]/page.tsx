import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  fetchCatalogItemDetail,
  fetchCatalogItems,
  fetchItemReviews,
  fetchRatingsForItems,
} from '@/lib/covie-api';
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
    fetchCatalogItemDetail(id, activeArea.lat, activeArea.lng),
    fetchItemReviews(id),
    fetchCatalogItems({ limit: 8, lat: activeArea.lat, lng: activeArea.lng }),
  ]);

  if (!item) {
    notFound();
  }

  const ratingsByItemId = await fetchRatingsForItems(
    relatedRes.items.filter((r) => r.id !== item.id).map((r) => r.id)
  );

  return (
    <ProductDetailClient
      item={item}
      reviews={reviews}
      relatedItems={relatedRes.items}
      ratingsByItemId={ratingsByItemId}
      initialVariantId={variantParam}
    />
  );
}
