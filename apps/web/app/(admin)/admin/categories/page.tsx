import { AdminCategoryManagementScreen } from "@/features/admin/categories/admin-category-management-screen";
import { AdminPageHeader } from "@/features/admin/admin-ui";
import { Folders } from "@phosphor-icons/react/dist/ssr";

export const metadata = {
  title: "Quản trị Danh mục & Thuộc tính | CoVie Admin",
  description: "Cấu hình phân cấp danh mục ngành hàng và thuộc tính động cho người bán",
};

export default function CategoriesPage() {
  return (
    <div className="ws-archetype-table">
      <AdminPageHeader
        title="Quản lý Ngành hàng & Thuộc tính"
        subtitle="Thiết lập cấu trúc cây danh mục và các trường thuộc tính động áp dụng cho người bán khi đăng bài"
        icon={<Folders size={22} weight="duotone" />}
      />

      <AdminCategoryManagementScreen />
    </div>
  );
}
