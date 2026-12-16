import { CatalogManagementList } from "@/features/catalog/catalog-management-list";
import { listCatalogItemsForServer } from "@/features/catalog/catalog-server-api";
import { Package, Storefront } from "@phosphor-icons/react/dist/ssr";
import { SellerPageHeader } from "@/features/seller/seller-page-header";
import { Button } from "@/components/ui/button";

export default async function CatalogPage({ params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params;
  const items = await listCatalogItemsForServer(merchantId);

  return (
    <section className="seller-stack ws-archetype-table">
      <SellerPageHeader
        title="Danh mục"
        icon={<Package size={22} weight="duotone" />}
        actions={
          <Button
            href={`/seller/${encodeURIComponent(merchantId)}/inventory`}
            variant="secondary"
            size="md"
            iconLeft={<Storefront size={18} weight="duotone" />}
          >
            Quản lý tồn kho
          </Button>
        }
      />
      <CatalogManagementList merchantId={merchantId} items={items} />
    </section>
  );
}
