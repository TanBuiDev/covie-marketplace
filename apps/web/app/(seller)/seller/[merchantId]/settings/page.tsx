import Link from "next/link";
import { ArrowRight, Bell, CreditCard, GearSix, Package, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { MerchantForm } from "@/features/merchant/merchant-form";
import { getMerchantForServer } from "@/features/merchant/merchant-server-api";
import { SellerPageHeader } from "@/features/seller/seller-page-header";

export default async function SellerSettingsPage({ params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params;
  const merchant = await getMerchantForServer(merchantId);

  return (
    <section className="seller-stack seller-settings-page ws-archetype-form">
      <SellerPageHeader
        title="Cài đặt shop"
        icon={<GearSix size={22} weight="duotone" />}
      />

      {/* FINTECH BILLING CALLOUT CARD */}
      <section
        style={{
          background: "linear-gradient(135deg, #ffffff 0%, #f0fdf4 100%)",
          border: "1px solid rgba(4, 120, 87, 0.18)",
          borderRadius: "16px",
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          boxShadow: "0 4px 16px -4px rgba(4, 120, 87, 0.06)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                background: "linear-gradient(135deg, #047857 0%, #065f46 100%)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 12px rgba(4, 120, 87, 0.25)",
                flexShrink: 0,
              }}
            >
              <CreditCard size={26} weight="duotone" />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700, color: "#0f172a" }}>
                  Thuê bao &amp; Quyền mở bán
                </h2>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    padding: "2px 8px",
                    borderRadius: "999px",
                    background: "#ecfdf5",
                    color: "#047857",
                    border: "1px solid rgba(4, 120, 87, 0.2)",
                  }}
                >
                  <ShieldCheck size={14} weight="fill" />
                  payOS VietQR
                </span>
              </div>
              <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "#64748b" }}>
                Quản lý gói định kỳ, gia hạn quyền niêm yết sản phẩm và kiểm tra lịch sử hóa đơn thanh toán tự động.
              </p>
            </div>
          </div>

          <Link
            href={`/seller/${encodeURIComponent(merchantId)}/billing`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              borderRadius: "10px",
              background: "#047857",
              color: "#ffffff",
              fontSize: "0.875rem",
              fontWeight: 600,
              textDecoration: "none",
              transition: "all 0.2s ease",
              boxShadow: "0 2px 6px rgba(4, 120, 87, 0.2)",
            }}
          >
            <span>Quản lý thuê bao</span>
            <ArrowRight size={16} weight="bold" />
          </Link>
        </div>
      </section>

      {/* QUICK HUB NAVIGATION CARDS */}
      <section
        aria-label="Trung tâm liên kết nhanh"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "16px",
        }}
      >
        <Link
          href={`/seller/${encodeURIComponent(merchantId)}/reputation`}
          style={{
            background: "#ffffff",
            border: "1px solid var(--seller-border, #e2e8f0)",
            borderRadius: "14px",
            padding: "18px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            textDecoration: "none",
            color: "inherit",
            transition: "all 0.2s ease",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "10px",
                background: "#ecfdf5",
                color: "#047857",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={24} weight="duotone" />
            </div>
            <div>
              <strong style={{ display: "block", fontSize: "0.95rem", color: "#0f172a" }}>
                Uy tín gian hàng
              </strong>
              <small style={{ color: "#64748b", fontSize: "0.8rem" }}>
                Tỷ lệ hoàn tất đơn &amp; độ tin cậy
              </small>
            </div>
          </div>
          <ArrowRight size={18} weight="bold" style={{ color: "#94a3b8" }} />
        </Link>

        <Link
          href={`/seller/${encodeURIComponent(merchantId)}/inventory`}
          style={{
            background: "#ffffff",
            border: "1px solid var(--seller-border, #e2e8f0)",
            borderRadius: "14px",
            padding: "18px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            textDecoration: "none",
            color: "inherit",
            transition: "all 0.2s ease",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "10px",
                background: "#eff6ff",
                color: "#2563eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Package size={24} weight="duotone" />
            </div>
            <div>
              <strong style={{ display: "block", fontSize: "0.95rem", color: "#0f172a" }}>
                Quản lý tồn kho
              </strong>
              <small style={{ color: "#64748b", fontSize: "0.8rem" }}>
                Cập nhật số lượng theo điểm bán
              </small>
            </div>
          </div>
          <ArrowRight size={18} weight="bold" style={{ color: "#94a3b8" }} />
        </Link>

        <Link
          href={`/seller/${encodeURIComponent(merchantId)}/notices`}
          style={{
            background: "#ffffff",
            border: "1px solid var(--seller-border, #e2e8f0)",
            borderRadius: "14px",
            padding: "18px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            textDecoration: "none",
            color: "inherit",
            transition: "all 0.2s ease",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "10px",
                background: "#fef3c7",
                color: "#d97706",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Bell size={24} weight="duotone" />
            </div>
            <div>
              <strong style={{ display: "block", fontSize: "0.95rem", color: "#0f172a" }}>
                Thông báo &amp; Kiểm duyệt
              </strong>
              <small style={{ color: "#64748b", fontSize: "0.8rem" }}>
                Cập nhật trạng thái duyệt từ Admin
              </small>
            </div>
          </div>
          <ArrowRight size={18} weight="bold" style={{ color: "#94a3b8" }} />
        </Link>
      </section>

      <MerchantForm key={merchant.etag || String(merchant.data.version ?? "merchant")} merchant={merchant} />
    </section>
  );
}
