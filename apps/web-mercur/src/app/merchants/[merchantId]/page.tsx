import { redirect } from 'next/navigation';

export default async function LegacyMerchantRedirectPage({
  params,
}: {
  params: Promise<{ merchantId: string }>;
}) {
  const { merchantId } = await params;
  redirect(`/sellers/${encodeURIComponent(merchantId)}`);
}
