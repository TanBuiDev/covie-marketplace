import { Suspense } from "react";
import { AdminCatalogScreen } from "@/features/admin/admin-catalog-screen";
import { AdminSurface } from "@/features/admin/admin-ui";

export const metadata = {
  title: "Nội dung đăng bán | CoVie Admin",
  description: "Kiểm duyệt nội dung & tiêu chuẩn đăng bán nội khu",
};

export default function ListingsPage() {
  return (
    <Suspense
      fallback={
        <AdminSurface>
          <p role="status">Đang tải nội dung…</p>
        </AdminSurface>
      }
    >
      <AdminCatalogScreen
        caseOpeningEnabled={process.env.COVIE_SOCIAL_V2_ADMIN_CASE_OPENING_ENABLED !== "false"}
      />
    </Suspense>
  );
}
