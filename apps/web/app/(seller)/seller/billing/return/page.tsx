import Link from "next/link";
import { requireUser } from "@/lib/auth/require-user";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { BillingReturnStatus } from "@/features/seller/billing-return-status";

/**
 * payOS return/cancel is UX only, never proof of settled payment.
 * The seller billing dashboard must poll authenticated invoice status from backend.
 */
export default async function BillingReturnPage({
  searchParams,
}: { searchParams: Promise<{ merchantId?: string }> }) {
  const { merchantId } = await searchParams;
  const href = merchantId && /^[0-9a-f-]{36}$/i.test(merchantId)
    ? `/seller/${encodeURIComponent(merchantId)}/billing` : "/seller";
  await requireUser();
  return (
    <main className="seller-entry seller-stack">
      <section className="seller-onboarding-section" style={{ maxWidth: "560px", margin: "40px auto", borderRadius: "20px", boxShadow: "0 10px 30px rgba(15, 23, 42, 0.06)", border: "1px solid #e2e8f0" }}>
        <div className="seller-onboarding-hero">
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              backgroundColor: "#ecfdf5",
              color: "#047857",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              boxShadow: "0 4px 12px rgba(4, 120, 87, 0.15)",
            }}
          >
            <ShieldCheck size={32} weight="duotone" aria-hidden="true" />
          </div>
          <div>
            <h1 style={{ fontSize: "22px", fontWeight: 700, margin: "0 0 6px 0", color: "#0f172a" }}>
              Đang xác minh thanh toán
            </h1>
            <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.55 }}>
              CoVie sẽ chỉ kích hoạt quyền mở bán sau khi máy chủ xác nhận giao dịch từ payOS.
              Việc trở lại trang này không có nghĩa thanh toán đã thành công.
            </p>
          </div>
        </div>

        <BillingReturnStatus merchantId={merchantId} href={href} />

        <div style={{ marginTop: "24px" }}>
          <Link
            href={href}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "14px",
              fontWeight: 600,
              color: "#047857",
              textDecoration: "none",
            }}
          >
            <ArrowLeft size={18} aria-hidden="true" /> Trở về Seller Center
          </Link>
        </div>
      </section>
    </main>
  );
}
