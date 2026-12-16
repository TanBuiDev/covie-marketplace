"use client";

import { CreditCard, ShieldWarning, ArrowRight, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect } from "react";

export function isBillingSubscriptionRequiredError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === "object") {
    const err = error as Record<string, unknown>;
    const code = String(err.code ?? (err.error && typeof err.error === "object" ? (err.error as Record<string, unknown>).code : ""));
    const message = String(err.message ?? (err.error && typeof err.error === "object" ? (err.error as Record<string, unknown>).message : ""));
    if (code === "BILLING_SUBSCRIPTION_REQUIRED" || code === "BILLING_PAYMENT_UNAVAILABLE") return true;
    if (message.toLowerCase().includes("subscription is required") || message.toLowerCase().includes("thuê bao")) return true;
  }
  return false;
}

export function SellerBillingGuardModal({
  merchantId,
  isOpen,
  onClose,
  title = "Cần kích hoạt thuê bao mở bán",
  description = "Gian hàng của bạn hiện chưa có quyền mở bán hợp lệ trên CoVie. Vui lòng kích hoạt gói thuê bao để tiếp tục đăng bán và hiển thị sản phẩm tới cư dân.",
}: {
  merchantId: string;
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-guard-title"
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: "var(--covie-surface)",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "460px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid var(--covie-border)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "24px 24px 0 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              backgroundColor: "var(--covie-brand-subtle)",
              color: "var(--covie-accent)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              boxShadow: "0 4px 12px rgba(4, 120, 87, 0.15)",
            }}
          >
            <CreditCard size={28} weight="duotone" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "var(--covie-muted)",
              padding: "6px",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={20} weight="bold" />
          </button>
        </div>

        <div style={{ padding: "20px 24px 24px 24px" }}>
          <h3
            id="billing-guard-title"
            style={{
              margin: "0 0 10px 0",
              fontSize: "19px",
              fontWeight: 700,
              color: "var(--covie-text)",
              lineHeight: 1.35,
            }}
          >
            {title}
          </h3>
          <p
            style={{
              margin: "0 0 20px 0",
              fontSize: "14px",
              color: "var(--covie-text-secondary)",
              lineHeight: 1.55,
            }}
          >
            {description}
          </p>

          <div
            style={{
              backgroundColor: "var(--covie-surface-muted)",
              border: "1px solid var(--covie-border)",
              borderRadius: "12px",
              padding: "12px 14px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginBottom: "24px",
              fontSize: "13px",
              color: "var(--covie-text-secondary)",
            }}
          >
            <ShieldWarning size={20} weight="duotone" style={{ color: "var(--covie-warning)", flexShrink: 0 }} />
            <span>Thanh toán an toàn từng lần bằng VietQR qua cổng payOS chính thức.</span>
          </div>

          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "10px 16px",
                borderRadius: "10px",
                border: "1px solid var(--covie-border-strong)",
                backgroundColor: "var(--covie-surface)",
                color: "var(--covie-text-secondary)",
                fontWeight: 600,
                fontSize: "14px",
                cursor: "pointer",
              }}
            >
              Để sau
            </button>
            <Link
              href={`/seller/${encodeURIComponent(merchantId)}/billing`}
              onClick={onClose}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 18px",
                borderRadius: "10px",
                border: "none",
                backgroundColor: "var(--covie-accent)",
                color: "#ffffff",
                fontWeight: 600,
                fontSize: "14px",
                textDecoration: "none",
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(4, 120, 87, 0.25)",
              }}
            >
              <span>Xem gói thuê bao</span>
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
