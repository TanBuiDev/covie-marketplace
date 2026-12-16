import { EmptyState } from "@/components/ui/empty-state";
import { InventoryTable } from "@/features/inventory/inventory-table";
import { readApiError } from "@/lib/api/api-error";
import { createServerReadClient } from "@/lib/api/server-api-client";
import { ArrowLeft, Package } from "@phosphor-icons/react/dist/ssr";
import { SellerPageHeader } from "@/features/seller/seller-page-header";
import { Button } from "@/components/ui/button";

export default async function InventoryPage({ params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params;
  const { data, response } = await (await createServerReadClient()).GET("/api/v1/merchants/{merchantId}/inventory", {
    params: { path: { merchantId } },
  });
  if (!response.ok || !data) throw await readApiError(response);

  return (
    <section className="seller-stack ws-archetype-table">
      <SellerPageHeader
        title="Tồn kho"
        description="Cập nhật số lượng cho các sản phẩm đang theo dõi tồn kho tại từng điểm bán."
        icon={<Package size={22} weight="duotone" />}
        actions={
          <Button
            href={`/seller/${encodeURIComponent(merchantId)}/catalog`}
            variant="secondary"
            size="md"
            iconLeft={<ArrowLeft size={16} weight="bold" />}
          >
            Quay lại danh mục
          </Button>
        }
      />
      {data.length ? (
        <InventoryTable merchantId={merchantId} items={data} />
      ) : (
        <EmptyState
          title="Chưa có tồn kho"
          description="Tồn kho sẽ xuất hiện khi sản phẩm được bán tại điểm bán và bật theo dõi số lượng."
          action={
            <Button
              href={`/seller/${encodeURIComponent(merchantId)}/catalog`}
              variant="primary"
              size="md"
            >
              Xem danh mục sản phẩm
            </Button>
          }
        />
      )}
    </section>
  );
}
