import { listLocationsForServer } from "@/features/merchant/merchant-server-api";
import { MerchantNeedList } from "@/features/needs/merchant-need-list";
import { Target } from "@phosphor-icons/react/dist/ssr";
import { SellerPageHeader } from "@/features/seller/seller-page-header";

export default async function MerchantNeedsPage({ params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params;
  const locations = await listLocationsForServer(merchantId);

  return (
    <section className="seller-stack ws-archetype-dashboard">
      <SellerPageHeader
        title="Cần mua phù hợp"
        description="Xem các nhu cầu phù hợp với điểm bán mà không hiển thị địa chỉ hoặc tọa độ riêng của người mua."
        icon={<Target size={22} weight="duotone" />}
      />
      <MerchantNeedList merchantId={merchantId} locations={locations} />
    </section>
  );
}
