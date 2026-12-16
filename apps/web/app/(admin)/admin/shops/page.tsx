import { AdminShopsScreen } from "@/features/admin/shops/admin-shops-screen";

export const metadata = {
  title: "Cửa hàng & Điểm bán | CoVie Admin",
  description: "Quản trị danh sách các chi nhánh, kho hàng và điểm bán nội khu",
};

export default function ShopsPage() {
  return <AdminShopsScreen />;
}
