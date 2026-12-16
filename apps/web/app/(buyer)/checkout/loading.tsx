import { Skeleton } from "@/components/ui/skeleton";

export default function CheckoutLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Đang chuẩn bị thanh toán"
      style={{ minHeight: "100dvh", background: "#fff", padding: "80px 16px" }}
    >
      <Skeleton variant="card" height={164} />
    </main>
  );
}
