"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AdminSuspensionAction({ status, onSubmit }: { status: string; onSubmit: (operation: "suspend" | "restore", reason?: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [intent, setIntent] = useState<"suspend" | "restore" | null>(null);
  const [error, setError] = useState<string>();
  const suspended = status === "SUSPENDED";
  const canSuspend = status === "ACTIVE" || status === "PAUSED";
  const canRestore = suspended;

  async function submit() {
    if (!intent) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(intent, intent === "suspend" ? reason.trim() : undefined);
      setReason("");
      setIntent(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể hoàn tất thao tác. Hãy tải lại dữ liệu trước khi thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="admin-action-row">
      <Button variant="danger" disabled={busy || !canSuspend} onClick={() => setIntent("suspend")}>Tạm ngưng</Button>
      <Button variant="secondary" disabled={busy || !canRestore} onClick={() => setIntent("restore")}>Khôi phục</Button>
      {!canSuspend && !canRestore ? <span className="admin-caption">Trạng thái hiện tại không có thao tác suspend/restore trong contract.</span> : null}
    </div>
    {intent ? <div className="dialog-backdrop" role="presentation" onMouseDown={event => { if (event.currentTarget === event.target && !busy) setIntent(null); }}>
      <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-suspension-title">
        <h2 id="admin-suspension-title">{intent === "suspend" ? "Xác nhận tạm ngưng" : "Xác nhận khôi phục"}</h2>
        <p>{intent === "suspend" ? "Tài khoản sẽ bị tạm ngưng theo quyền và chính sách do máy chủ áp dụng." : "Tài khoản sẽ được gửi yêu cầu khôi phục theo quyền do máy chủ áp dụng."}</p>
        {intent === "suspend" ? (
          <div style={{ marginBottom: "16px" }}>
            <Input
              label="Lý do"
              id="admin-suspension-reason"
              value={reason}
              onChange={event => setReason(event.target.value)}
              placeholder="Nhập mã lý do quản trị"
              autoFocus
              maxLength={60}
            />
          </div>
        ) : null}
        {error ? <p className="admin-error" role="alert">{error}</p> : null}
        <div className="dialog-actions">
          <Button variant="secondary" disabled={busy} onClick={() => setIntent(null)}>Huỷ</Button>
          <Button variant={intent === "suspend" ? "danger" : "primary"} disabled={busy || (intent === "suspend" && !reason.trim())} loading={busy} onClick={() => void submit()}>{busy ? "Đang xử lý…" : "Xác nhận"}</Button>
        </div>
      </div>
    </div> : null}
  </>;
}
