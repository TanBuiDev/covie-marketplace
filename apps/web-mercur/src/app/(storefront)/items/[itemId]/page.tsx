import { redirect } from 'next/navigation';

export default async function LegacyItemRedirectPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { itemId } = await params;
  redirect(`/products/${encodeURIComponent(itemId)}`);
}
