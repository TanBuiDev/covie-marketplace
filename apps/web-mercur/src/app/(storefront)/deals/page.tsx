import { Offers } from '@/components/deals/offers';

export const metadata = { title: 'Ưu đãi cửa hàng' };
export default async function DealsPage({
  searchParams
}: {
  searchParams: Promise<{ merchantId?: string }>;
}) {
  const { merchantId } = await searchParams;
  return <Offers merchant={merchantId} />;
}
