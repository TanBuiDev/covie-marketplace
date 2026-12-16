"use client";

import { useState } from "react";
import { FloppyDisk } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { Input } from "@/components/ui/input";
import { AdminStatusChip } from "./admin-ui";

export type AdminSettingDefinition = {
  key: string;
  valueType: string;
  defaultValue: unknown;
  allowedScopes: string[];
  effectiveValue?: unknown;
};

export type SettingMetadata = {
  title: string;
  description: string;
  unit?: string;
  options?: { value: string; label: string; description?: string }[];
};

export const SETTING_METADATA: Record<string, SettingMetadata> = {
  "moderation.mode": {
    title: "Chế độ kiểm duyệt tin đăng",
    description: "Quy định quy trình xét duyệt tin đăng sản phẩm trước khi công khai lên sàn thương mại nội khu.",
    options: [
      { value: "AUTO_PUBLISH", label: "AUTO_PUBLISH", description: "Tự động phê duyệt và hiển thị ngay khi người bán đăng tải." },
      { value: "MANUAL_REVIEW", label: "MANUAL_REVIEW", description: "Kiểm duyệt thủ công toàn bộ tin đăng trước khi hiển thị." },
      { value: "HYBRID", label: "HYBRID", description: "Kết hợp tự động cho người bán uy tín và kiểm duyệt thủ công nếu có nghi vấn." },
    ],
  },
  "review.enabled": {
    title: "Đánh giá & Nhận xét cư dân",
    description: "Cho phép người mua gửi đánh giá sao và bình luận nhận xét sau khi đơn hàng hoàn tất.",
  },
  "reputation.warning_threshold_basis_points": {
    title: "Ngưỡng cảnh báo uy tín người bán",
    description: "Mức điểm uy tín tối thiểu trước khi kích hoạt cảnh báo và hạn chế quyền bán (1 điểm cơ bản = 0.01%, 8000 = 80%).",
    unit: "basis points (8000 = 80%)",
  },
  "order.confirmation_timeout_minutes": {
    title: "Thời hạn người bán xác nhận đơn",
    description: "Khoảng thời gian tối đa để người bán bấm xác nhận chuẩn bị hàng trước khi hệ thống tự động hủy đơn.",
    unit: "phút",
  },
  "order.auto_complete_hours": {
    title: "Thời hạn tự động hoàn tất đơn hàng",
    description: "Sau khi người bán bấm đã giao hàng, hệ thống tự động chuyển sang hoàn tất nếu người mua không khiếu nại.",
    unit: "giờ",
  },
  "order.long_issue_timeout_hours": {
    title: "Thời hạn xử lý khiếu nại phát sinh",
    description: "Thời gian tối đa để hai bên thỏa thuận khiếu nại trước khi chuyển tiếp cho ban quản trị can thiệp.",
    unit: "giờ",
  },
  "pickup.no_show_grace_minutes": {
    title: "Thời gian chờ nhận hàng tại sảnh (Pickup)",
    description: "Thời gian ân hạn tối đa cho người mua đến nhận hàng tại điểm hẹn trước khi tính vắng mặt.",
    unit: "phút",
  },
  "need_request.max_response_items_per_location": {
    title: "Số lượt phản hồi tối đa cho bài Cần mua",
    description: "Giới hạn số lời chào hàng mà các shop có thể gửi vào một bài đăng Cần mua tại mỗi khu vực.",
    unit: "sản phẩm / báo giá",
  },
  "moderation.hybrid_adverse_lookback_days": {
    title: "Chu kỳ tra cứu lịch sử vi phạm (Hybrid)",
    description: "Số ngày dữ liệu quá khứ được rà soát để tính toán điểm rủi ro khi kiểm duyệt theo mô hình Hybrid.",
    unit: "ngày",
  },
  "reputation.minimum_eligible_orders_for_warning": {
    title: "Số đơn hàng tối thiểu để đánh giá uy tín",
    description: "Người bán cần tích lũy tối thiểu số đơn này trước khi điểm uy tín bắt đầu được tính và áp dụng chế tài cảnh báo.",
    unit: "đơn hàng",
  },
  "bulk.max_items": {
    title: "Giới hạn thao tác hàng loạt",
    description: "Số lượng bản ghi tối đa được phép cập nhật hoặc xử lý đồng thời trong một tác vụ.",
    unit: "bản ghi",
  },
  "billing.enforcement_enabled": {
    title: "Bắt buộc kiểm tra gói cước Seller (Enforcement)",
    description: "Áp dụng kiểm tra trạng thái gói cước đối với tất cả người bán trước khi cho phép đăng tin.",
  },
  "billing.seller_registration_enabled": {
    title: "Cho phép đăng ký mới gói bán hàng",
    description: "Mở cổng cho phép người dùng đăng ký hoặc nâng cấp gói tài khoản bán hàng trên hệ thống.",
  },
  "billing.reminders_enabled": {
    title: "Tự động gửi thông báo nhắc gia hạn gói",
    description: "Hệ thống tự động gửi thông báo khi gói cước bán hàng sắp đến kỳ gia hạn.",
  },
  "billing.checkout_hourly_limit": {
    title: "Giới hạn yêu cầu thanh toán gói cước / giờ",
    description: "Số lượng giao dịch tạo link thanh toán tối đa mỗi giờ nhằm chống gian lận và tấn công lạm dụng.",
    unit: "giao dịch / giờ",
  },
  "billing.finance_roles_enabled": {
    title: "Phân quyền quản trị tài chính chuyên trách",
    description: "Tách bạch vai trò phê duyệt (Approver) và vận hành (Operator) trong đối soát số liệu thanh toán.",
  },
};

export function serializeSettingValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if ("nodeType" in obj) {
      if (obj.nodeType === "BOOLEAN") return String(Boolean(obj.boolean));
      if (obj.nodeType === "STRING" && "textValue" in obj) return String(obj.textValue ?? "");
    }
  }
  try { return JSON.stringify(value); }
  catch { return String(value ?? ""); }
}

function SettingRow({
  definition,
  onSave,
  onReload,
}: {
  definition: AdminSettingDefinition;
  onSave?: (key: string, value: string) => Promise<void>;
  onReload?: () => Promise<void>;
}) {
  const effective = serializeSettingValue(definition.effectiveValue ?? definition.defaultValue);
  const [value, setValue] = useState(effective);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const canEditGlobal = definition.allowedScopes.includes("GLOBAL") && Boolean(onSave);
  const meta = SETTING_METADATA[definition.key];

  async function save() {
    if (!onSave) return;
    setSaving(true);
    setError(undefined);
    try {
      await onSave(definition.key, value);
      setConfirming(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể lưu cấu hình. Dữ liệu có thể đã thay đổi; hãy tải lại trước khi thử lại.");
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  }

  const currentOption = meta?.options?.find(opt => opt.value === value);

  return (
    <article className="admin-setting-row">
      <div className="admin-setting-row__description">
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <strong style={{ fontSize: "15px", fontWeight: "600", color: "var(--covie-text)" }}>
            {meta?.title || definition.key}
          </strong>
          <code style={{ fontSize: "12px", color: "var(--covie-muted)", background: "var(--covie-subtle)", padding: "2px 6px", borderRadius: "4px", width: "fit-content", fontFamily: "monospace" }}>
            {definition.key}
          </code>
        </div>
        <p style={{ color: "var(--covie-text-secondary)", fontSize: "13px", lineHeight: "1.4" }}>
          {meta?.description || `Cấu hình tham số hệ thống kiểu ${definition.valueType}.`}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center", marginTop: "4px" }}>
          <span style={{ fontSize: "11px", color: "var(--covie-text-secondary)", background: "var(--covie-surface-muted)", border: "1px solid var(--covie-border)", padding: "2px 6px", borderRadius: "4px" }}>
            Kiểu {definition.valueType}
          </span>
          {canEditGlobal ? <AdminStatusChip label="Cần xác nhận" tone="warning" /> : <AdminStatusChip label="Chỉ đọc" tone="neutral" />}
        </div>
      </div>
      <div className="admin-setting-row__editor">
        <label className="admin-field">
          <span>Giá trị thiết lập</span>
          {definition.valueType.toUpperCase() === "BOOLEAN" ? (
            <SelectDropdown
              value={value.toLowerCase()}
              onChange={val => setValue(val)}
              disabled={!canEditGlobal || saving}
              options={[
                { value: "true", label: "Bật (true)" },
                { value: "false", label: "Tắt (false)" },
              ]}
              aria-label="Giá trị thiết lập"
            />
          ) : meta?.options ? (
            <div style={{ display: "grid", gap: "6px" }}>
              <SelectDropdown
                value={value}
                onChange={val => setValue(val)}
                disabled={!canEditGlobal || saving}
                options={meta.options.map(opt => ({
                  value: opt.value,
                  label: opt.label || opt.value,
                  hint: opt.description,
                }))}
                aria-label="Giá trị thiết lập"
              />
              {currentOption?.description && (
                <div style={{ fontSize: "12px", color: "var(--covie-accent)", background: "var(--covie-brand-subtle)", border: "1px solid var(--covie-brand-border)", padding: "4px 8px", borderRadius: "6px" }}>
                  💡 {currentOption.description}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Input
                type={["NUMBER", "INTEGER"].includes(definition.valueType.toUpperCase()) ? "number" : "text"}
                value={value}
                onChange={event => setValue(event.target.value)}
                disabled={!canEditGlobal || saving}
                iconRight={meta?.unit ? <span style={{ fontSize: "13px", color: "var(--covie-muted)", fontWeight: 500 }}>{meta.unit}</span> : undefined}
                aria-label="Giá trị thiết lập"
              />
            </div>
          )}
          <small>Hiệu lực: {effective || "—"} · Mặc định: {serializeSettingValue(definition.defaultValue) || "—"} · Nguồn: API hệ thống</small>
        </label>
        {error ? (
          <div>
            <p className="admin-error" role="alert">{error}</p>
            {onReload ? (
              <Button variant="ghost" type="button" onClick={() => void onReload()}>
                Tải lại cấu hình mới nhất
              </Button>
            ) : null}
          </div>
        ) : null}
        <div className="admin-setting-row__actions">
          <Button
            variant="secondary"
            disabled={!canEditGlobal || saving || value === effective}
            onClick={() => setConfirming(true)}
            iconLeft={<FloppyDisk size={16} weight="bold" />}
          >
            Lưu thay đổi
          </Button>
        </div>
      </div>
      {confirming ? (
        <div className="dialog-backdrop" role="presentation">
          <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby={`setting-confirm-${definition.key}`}>
            <h2 id={`setting-confirm-${definition.key}`}>Xác nhận thay đổi cấu hình</h2>
            <p>
              Giá trị mới cho <strong>{meta?.title || definition.key}</strong> (<code>{definition.key}</code>) sẽ được cập nhật lên hệ thống với kiểm soát phiên bản an toàn (ETag).
            </p>
            <div className="dialog-actions">
              <Button variant="secondary" disabled={saving} onClick={() => setConfirming(false)}>
                Huỷ
              </Button>
              <Button variant="primary" disabled={saving} loading={saving} onClick={() => void save()}>
                {saving ? "Đang lưu…" : "Xác nhận lưu"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function SettingsEditor({
  definitions,
  onSave,
  onReload,
}: {
  definitions: AdminSettingDefinition[];
  onSave?: (key: string, value: string) => Promise<void>;
  onReload?: () => Promise<void>;
}) {
  if (!definitions.length) {
    return (
      <div className="admin-surface">
        <p className="admin-muted">Không có cấu hình phù hợp section hiện tại hoặc API chưa trả định nghĩa.</p>
      </div>
    );
  }
  return (
    <div className="admin-settings-list">
      {definitions.map(definition => (
        <SettingRow
          key={`${definition.key}:${serializeSettingValue(definition.effectiveValue ?? definition.defaultValue)}`}
          definition={definition}
          onSave={onSave}
          onReload={onReload}
        />
      ))}
    </div>
  );
}
