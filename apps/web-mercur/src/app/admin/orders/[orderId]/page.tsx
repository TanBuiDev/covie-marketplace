import { redirect } from 'next/navigation';

export default async function AdminOrderDetailRedirect({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  redirect(`/admin/orders/${orderId}/history`);
}
