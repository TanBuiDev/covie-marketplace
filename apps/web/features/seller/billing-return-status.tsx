"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowClockwise, CheckCircle, ShieldCheck } from "@phosphor-icons/react";
import { requestBrowserApi } from "@/lib/api/api-client";
import type { components } from "@covie/api-client";

type Invoice = Required<components["schemas"]["InvoiceSummary"]>;

export function BillingReturnStatus({
  merchantId,
  href,
}: {
  merchantId?: string;
  href: string;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [paid, setPaid] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  useEffect(() => {
    if (!merchantId) return;
    let active = true;

    async function checkInvoice() {
      if (!merchantId) return;
      try {
        setChecking(true);
        const res = await requestBrowserApi("GET", `/api/v1/merchants/${encodeURIComponent(merchantId)}/billing/invoices`);
        if (!res.ok) return;
        const invoices = (await res.json()) as Invoice[];
        const latest = invoices[0];
        if (latest && latest.status === "PAID" && active) {
          setPaid(true);
          setCountdown(3);
        }
      } catch {
        // Safe read only
      } finally {
        if (active) setChecking(false);
      }
    }

    void checkInvoice();
    const interval = setInterval(() => void checkInvoice(), 4000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [merchantId]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      router.push(href);
      return;
    }
    const timer = setTimeout(() => setCountdown(c => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [countdown, href, router]);

  if (paid) {
    return (
      <div
        role="status"
        style={{
          marginTop: "20px",
          padding: "16px",
          borderRadius: "14px",
          backgroundColor: "var(--covie-brand-subtle)",
          border: "1px solid var(--covie-brand-border)",
          color: "var(--covie-accent)",
          display: "flex",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <CheckCircle size={28} weight="fill" />
        <div>
          <strong style={{ display: "block", fontSize: "15px" }}>Thanh toán đã được máy chủ xác nhận thành công!</strong>
          <span style={{ fontSize: "13px" }}>
            Tự động chuyển về Seller Center sau {countdown ?? 1} giây...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        marginTop: "20px",
        padding: "16px",
        borderRadius: "14px",
        backgroundColor: "var(--covie-surface-muted)",
        border: "1px solid var(--covie-border)",
        color: "var(--covie-text-secondary)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        flexWrap: "wrap",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <span
          style={{
            display: "inline-block",
            width: "10px",
            height: "10px",
            borderRadius: "50%",
            backgroundColor: "var(--covie-accent)",
            animation: checking ? "ping 1s cubic-bezier(0, 0, 0.2, 1) infinite" : "none",
          }}
        />
        <span style={{ fontSize: "13.5px" }}>
          {checking ? "Đang đồng bộ trạng thái giao dịch..." : "Đang chờ máy chủ xác minh từ payOS..."}
        </span>
      </div>
      {merchantId && (
        <button
          type="button"
          onClick={() => {
            setChecking(true);
            void requestBrowserApi("GET", `/api/v1/merchants/${encodeURIComponent(merchantId)}/billing/invoices`)
              .then(async res => {
                if (res.ok) {
                  const items = (await res.json()) as Invoice[];
                  if (items[0]?.status === "PAID") {
                    setPaid(true);
                    setCountdown(3);
                  }
                }
              })
              .finally(() => setChecking(false));
          }}
          disabled={checking}
          style={{
            background: "var(--covie-surface)",
            border: "1px solid var(--covie-border-strong)",
            borderRadius: "8px",
            padding: "6px 12px",
            fontSize: "12.5px",
            fontWeight: 600,
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            color: "var(--covie-text)",
          }}
        >
          <ArrowClockwise size={14} className={checking ? "spin" : ""} />
          <span>Kiểm tra ngay</span>
        </button>
      )}
    </div>
  );
}
