"use client";

import { CheckCircle, WarningCircle, Clock, ShieldWarning } from "@phosphor-icons/react";

export type BillingStatusKind = "ACTIVE" | "EXPIRING_SOON" | "GRACE_PERIOD" | "SUBSCRIPTION_REQUIRED" | "DISABLED";

export function BillingStatusBadge({
  status,
  daysRemaining,
  compact = false,
}: {
  status: BillingStatusKind;
  daysRemaining?: number | null;
  compact?: boolean;
}) {
  switch (status) {
    case "ACTIVE":
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: compact ? "3px 8px" : "5px 12px",
            borderRadius: "20px",
            backgroundColor: "var(--covie-brand-subtle)",
            color: "var(--covie-accent)",
            border: "1px solid var(--covie-brand-border)",
            fontSize: compact ? "12px" : "13px",
            fontWeight: 600,
          }}
        >
          <CheckCircle size={compact ? 14 : 16} weight="fill" />
          <span>
            {daysRemaining != null && daysRemaining > 0
              ? `Quyền mở bán: Còn ${daysRemaining} ngày`
              : "Quyền mở bán hợp lệ"}
          </span>
        </span>
      );

    case "EXPIRING_SOON":
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: compact ? "3px 8px" : "5px 12px",
            borderRadius: "20px",
            backgroundColor: "var(--covie-warning-bg)",
            color: "var(--covie-warning)",
            border: "1px solid var(--covie-warning-border)",
            fontSize: compact ? "12px" : "13px",
            fontWeight: 600,
          }}
        >
          <Clock size={compact ? 14 : 16} weight="duotone" />
          <span>
            {daysRemaining != null && daysRemaining > 0
              ? `Sắp hết hạn: Còn ${daysRemaining} ngày`
              : "Thuê bao sắp hết hạn"}
          </span>
        </span>
      );

    case "GRACE_PERIOD":
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: compact ? "3px 8px" : "5px 12px",
            borderRadius: "20px",
            backgroundColor: "var(--covie-warning-bg)",
            color: "var(--covie-warning)",
            border: "1px solid var(--covie-warning-border)",
            fontSize: compact ? "12px" : "13px",
            fontWeight: 600,
          }}
        >
          <WarningCircle size={compact ? 14 : 16} weight="fill" />
          <span>Thời gian ân hạn (chỉ đọc)</span>
        </span>
      );

    case "SUBSCRIPTION_REQUIRED":
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: compact ? "3px 8px" : "5px 12px",
            borderRadius: "20px",
            backgroundColor: "#fff1f2",
            color: "#be123c",
            border: "1px solid #fecdd3",
            fontSize: compact ? "12px" : "13px",
            fontWeight: 600,
          }}
        >
          <ShieldWarning size={compact ? 14 : 16} weight="fill" />
          <span>Cần kích hoạt thuê bao</span>
        </span>
      );

    case "DISABLED":
    default:
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: compact ? "3px 8px" : "5px 12px",
            borderRadius: "20px",
            backgroundColor: "var(--covie-subtle)",
            color: "var(--covie-text-secondary)",
            border: "1px solid var(--covie-border-strong)",
            fontSize: compact ? "12px" : "13px",
            fontWeight: 600,
          }}
        >
          <span>Chưa kích hoạt thu phí</span>
        </span>
      );
  }
}
