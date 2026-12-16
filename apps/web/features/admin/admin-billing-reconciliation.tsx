"use client";

import { useRef, useState, type FormEvent } from "react";
import type { components } from "@covie/api-client";
import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { SelectDropdown, type DropdownOption } from "@/components/ui/select-dropdown";
import { ArrowsClockwise, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import styles from "./admin-billing-screen.module.css";

type Invoice = components["schemas"]["Invoice"];
type ReconciliationRequest = components["schemas"]["AdminBillingReconciliationRequest"];
type ReconciliationResult = components["schemas"]["AdminBillingReconciliationResponse"];

export function AdminBillingReconciliation({ invoices, onComplete }: {
  invoices: readonly Invoice[];
  onComplete: () => void | Promise<void>;
}) {
  const [invoiceId, setInvoiceId] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ReconciliationResult>();
  const inFlight = useRef(false);
  const retry = useRef<{ identity: string; key: string } | null>(null);
  const eligible = invoices.filter(invoice => invoice.id && invoice.allowedActions?.includes("RECONCILE"));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !reason.trim() || !eligible.some(invoice => invoice.id === invoiceId)) return;
    const body: ReconciliationRequest = { reason: reason.trim() };
    const identity = JSON.stringify({ invoiceId, body });
    if (retry.current?.identity !== identity) retry.current = { identity, key: `admin-reconcile-${crypto.randomUUID()}` };
    const key = retry.current.key;
    inFlight.current = true;
    setPending(true);
    setError("");
    setResult(undefined);
    try {
      const response = await requestBrowserApi("POST", `/api/v1/admin/billing/invoices/${invoiceId}/reconciliation`,
        body, { "Idempotency-Key": key });
      if (!response.ok) throw await readApiError(response);
      const checked: ReconciliationResult = await response.json();
      setResult(checked);
      retry.current = null;
      await onComplete();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể đối soát. Thử lại cùng yêu cầu để kiểm tra kết quả.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (eligible.length === 0) return null;

  const invoiceOptions: DropdownOption<string>[] = eligible.map(invoice => ({
    value: invoice.id || "",
    label: invoice.invoiceNumber || invoice.id || "Hóa đơn",
    hint: invoice.status,
  }));

  return (
    <div className={styles.reconciliationContainer}>
      <section className={styles.reconciliationCard} aria-labelledby="billing-reconciliation-heading">
        <div className={styles.reconciliationHeader}>
          <div className={styles.reconciliationTitleGroup}>
            <div className={styles.reconciliationIcon}>
              <ArrowsClockwise size={18} weight="duotone" />
            </div>
            <div>
              <h3 id="billing-reconciliation-heading" style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                Đối soát thanh toán
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--admin-text-secondary, #64748b)" }}>
                Kiểm tra trạng thái đã xác minh từ payOS, không tạo khoản thu mới hoặc hoàn tiền. Không nhập khóa bí mật hay thông tin ngân hàng vào lý do.
              </p>
            </div>
          </div>
          <span className={`${styles.statusChip} ${styles.statusNeutral}`}>
            {eligible.length} hóa đơn cần đối soát
          </span>
        </div>

        <form onSubmit={event => void submit(event)} aria-busy={pending} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className={styles.reconciliationFormGrid}>
            <div style={{ margin: 0 }}>
              <SelectDropdown
                id="billing-reconciliation-invoice"
                label="Hóa đơn cần đối soát"
                required
                disabled={pending}
                placeholder="Chọn hóa đơn"
                value={invoiceId}
                options={invoiceOptions}
                onChange={val => {
                  setInvoiceId(val);
                  setResult(undefined);
                }}
              />
            </div>
            <div className="admin-field" style={{ margin: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label htmlFor="billing-reconciliation-reason" style={{ fontWeight: 600, fontSize: "13px" }}>
                  Lý do đối soát
                </label>
                <small style={{ color: "var(--covie-muted)", fontSize: "11px" }}>{reason.length}/400 ký tự</small>
              </div>
              <textarea id="billing-reconciliation-reason" required maxLength={400} rows={2} disabled={pending}
                placeholder="Ví dụ: Kiểm tra trạng thái giao dịch chưa nhận webhook payOS..."
                value={reason} onChange={event => { setReason(event.target.value); setResult(undefined); }}
                style={{ borderRadius: "8px", border: "1px solid var(--covie-border-strong)", padding: "8px 12px", fontSize: "13px" }} />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              loading={pending}
              disabled={pending || !reason.trim() || !eligible.some(invoice => invoice.id === invoiceId)}
              iconLeft={!pending ? <ArrowsClockwise size={16} /> : undefined}
            >
              {pending ? "Đang đối soát…" : "Đối soát với payOS"}
            </Button>
          </div>
        </form>

        {error ? <p role="alert" className="admin-error" style={{ margin: 0 }}>{error}</p> : null}

        {result ? (
          <div role="status" className={styles.reconciliationResultBox}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {result.discrepancy === "NONE" ? (
                <CheckCircle size={18} weight="duotone" style={{ color: "var(--covie-accent)" }} />
              ) : (
                <WarningCircle size={18} weight="duotone" style={{ color: "var(--covie-danger)" }} />
              )}
              <strong>Kết quả đối soát:</strong>
              <span className={`${styles.statusChip} ${result.discrepancy === "NONE" ? styles.statusPaid : styles.statusPending}`}>
                {result.discrepancy === "NONE" ? "Khớp hoàn toàn" : `Lệch: ${result.discrepancy}`}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "13px" }}>
              Hóa đơn: {result.invoiceStatus}; payOS: {result.providerStatus}; kết quả: {result.discrepancy}.
            </p>
            <p style={{ margin: 0, fontSize: "12px", color: "var(--covie-muted)" }}>
              Kiểm tra lúc: {result.checkedAt ? new Intl.DateTimeFormat("vi-VN", {
                dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh",
              }).format(new Date(result.checkedAt)) : "Không rõ"} (Asia/Ho_Chi_Minh).
            </p>
            <p style={{ margin: 0, fontSize: "12px", color: "var(--covie-muted)" }}>
              Kết quả của lần kiểm tra này, không phải trạng thái cập nhật liên tục.
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
