import { redirect } from 'next/navigation';

/**
 * Legacy CoVie Seller URL compatibility adapter (`apps/web/app/(seller)/seller/[merchantId]/**`).
 * Preserves merchantId scope via `?merchantId=` query parameter and maps legacy subpaths
 * (contacts, delivery, minimum-order, shipping, billing/return, etc.) to canonical Mercur Seller routes.
 */
export default async function LegacySellerMerchantRedirect({
  params,
}: {
  params: Promise<{ merchantId: string; slug?: string[] }>;
}) {
  const { merchantId, slug = [] } = await params;
  const query = `?merchantId=${encodeURIComponent(merchantId)}`;

  if (slug.length === 0) {
    redirect(`/seller${query}`);
  }

  const [first, second, third] = slug;

  // Location sub-tabs from legacy routes
  if (first === 'locations' && second && third) {
    const tabMap: Record<string, string> = {
      delivery: 'delivery',
      shipping: 'shipping',
      'minimum-order': 'general',
      hours: 'hours',
    };
    const tab = tabMap[third];
    if (tab) {
      redirect(`/seller/locations/${encodeURIComponent(second)}?tab=${tab}&merchantId=${encodeURIComponent(merchantId)}`);
    }
  }

  if (first === 'contacts') {
    redirect(`/seller/settings${query}`);
  }

  if (first === 'delivery' || first === 'shipping' || first === 'minimum-order') {
    redirect(`/seller/locations${query}`);
  }

  const joined = slug.map((s) => encodeURIComponent(s)).join('/');
  redirect(`/seller/${joined}${query}`);
}
