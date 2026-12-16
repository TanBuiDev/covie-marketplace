import { SellerReputation } from "@/features/seller/seller-reputation";
import { readApiError } from "@/lib/api/api-error";
import { createServerReadClient } from "@/lib/api/server-api-client";
import { ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { SellerPageHeader } from "@/features/seller/seller-page-header";

export default async function SellerReputationPage({ params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params;
  const client = await createServerReadClient();
  const result = await client.GET("/api/v1/catalog/merchants/{merchantId}", {
    params: { path: { merchantId } },
  });

  if (!result.response.ok && result.response.status !== 404) {
    throw await readApiError(result.response);
  }

  return (
    <section className="seller-stack ws-archetype-dashboard">
      <SellerPageHeader
        title="Uy tín gian hàng"
        description="Theo dõi đánh giá hiệu suất giao dịch và chỉ số hoàn thành đơn thực tế."
        icon={<ShieldCheck size={22} weight="duotone" />}
      />
      <SellerReputation reputation={result.data?.reputation} />
    </section>
  );
}
