import { listLocationsForServer } from "@/features/merchant/merchant-server-api";
import { OrderList } from "@/features/orders/order-list";
import { Receipt } from "@phosphor-icons/react/dist/ssr";
import { SellerPageHeader } from "@/features/seller/seller-page-header";

export default async function MerchantOrdersPage({ params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params;
  const locations = await listLocationsForServer(merchantId);

  return (
    <section className="seller-stack ws-archetype-table">
      <SellerPageHeader
        title="Đơn hàng"
        icon={<Receipt size={22} weight="duotone" />}
      />
      <OrderList merchantId={merchantId} sellerBase={`/seller/${encodeURIComponent(merchantId)}/orders`} locations={locations} />
    </section>
  );
}
