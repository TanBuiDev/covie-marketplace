"use client";

import React, { useState, useEffect } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import type {
  CategoryAttributeDefinition,
  CategoryAttributeType,
} from "./admin-category-api";

interface AdminAttributeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: {
    name: string;
    attributeKey: string;
    dataType: CategoryAttributeType;
    isRequired: boolean;
    isFilterable: boolean;
    sortOrder: number;
    options: string[];
  }) => Promise<void>;
  attribute?: CategoryAttributeDefinition | null;
  saving?: boolean;
}

export function AdminAttributeModal({
  isOpen,
  onClose,
  onSave,
  attribute,
  saving = false,
}: AdminAttributeModalProps) {
  const [name, setName] = useState("");
  const [attributeKey, setAttributeKey] = useState("");
  const [dataType, setDataType] = useState<CategoryAttributeType>("TEXT");
  const [isRequired, setIsRequired] = useState(false);
  const [isFilterable, setIsFilterable] = useState(false);
  const [sortOrder, setSortOrder] = useState(1);
  const [options, setOptions] = useState<string[]>([]);
  const [newOptionInput, setNewOptionInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (attribute) {
        setName(attribute.name);
        setAttributeKey(attribute.attributeKey);
        setDataType(attribute.dataType);
        setIsRequired(attribute.required);
        setIsFilterable(attribute.filterable);
        setSortOrder(attribute.sortOrder);
        setOptions(attribute.options ? attribute.options.map((o) => o.value) : []);
      } else {
        setName("");
        setAttributeKey("");
        setDataType("TEXT");
        setIsRequired(false);
        setIsFilterable(false);
        setSortOrder(1);
        setOptions([]);
      }
      setNewOptionInput("");
      setError(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [attribute, isOpen]);

  if (!isOpen) return null;

  const handleNameChange = (val: string) => {
    setName(val);
    if (!attribute) {
      // Auto-generate key from name if new
      const key = val
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
      setAttributeKey(key);
    }
  };

  const handleAddOption = () => {
    const trimmed = newOptionInput.trim();
    if (!trimmed) return;
    if (options.includes(trimmed)) {
      setError(`Lựa chọn '${trimmed}' đã tồn tại.`);
      return;
    }
    setOptions([...options, trimmed]);
    setNewOptionInput("");
    setError(null);
  };

  const handleRemoveOption = (indexToRemove: number) => {
    setOptions(options.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Vui lòng nhập tên thuộc tính.");
      return;
    }
    if ((dataType === "SINGLE_SELECT" || dataType === "MULTI_SELECT") && options.length === 0) {
      setError("Kiểu dữ liệu lựa chọn yêu cầu ít nhất một tùy chọn.");
      return;
    }
    try {
      setError(null);
      await onSave({
        name: name.trim(),
        attributeKey: attributeKey.trim(),
        dataType,
        isRequired,
        isFilterable,
        sortOrder,
        options,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Đã có lỗi xảy ra.";
      setError(msg);
    }
  };

  const isSelect = dataType === "SINGLE_SELECT" || dataType === "MULTI_SELECT";

  const modalTitle = attribute ? "Chỉnh sửa thuộc tính" : "Thêm thuộc tính ngành hàng";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle="Định cấu hình trường thông tin động áp dụng khi đăng bán"
      size="md"
    >
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "grid", gap: "16px" }}>
          {error && <Alert tone="error">{error}</Alert>}

            <Input
              label="Tên thuộc tính hiển thị"
              required
              id="attr-name"
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Ví dụ: Hạn sử dụng, Kích cỡ, Chứng nhận"
            />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", alignItems: "flex-end" }}>
              <div>
                <Input
                  label="Mã thuộc tính (Key)"
                  id="attr-key"
                  type="text"
                  value={attributeKey}
                  onChange={(e) => setAttributeKey(e.target.value)}
                  placeholder="expiry_info"
                  inputClassName="font-mono"
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)", marginBottom: "6px" }}>
                  Kiểu dữ liệu <span style={{ color: "var(--covie-danger)" }}>*</span>
                </label>
                <SelectDropdown
                  value={dataType}
                  onChange={(val) => setDataType(val as CategoryAttributeType)}
                  options={[
                    { value: "TEXT", label: "Văn bản (TEXT)" },
                    { value: "NUMBER", label: "Số / Khối lượng (NUMBER)" },
                    { value: "BOOLEAN", label: "Có / Không (BOOLEAN)" },
                    { value: "SINGLE_SELECT", label: "Chọn 1 giá trị (SINGLE_SELECT)" },
                    { value: "MULTI_SELECT", label: "Chọn nhiều giá trị (MULTI_SELECT)" },
                  ]}
                />
              </div>
            </div>

            {/* Checkboxes */}
            <div style={{ display: "flex", gap: "24px", padding: "10px 0" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "14px", color: "var(--covie-text-secondary)" }}>
                <input
                  type="checkbox"
                  checked={isRequired}
                  onChange={(e) => setIsRequired(e.target.checked)}
                  style={{ width: "16px", height: "16px", accentColor: "#0284c7" }}
                />
                Bắt buộc điền khi đăng bán
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "14px", color: "var(--covie-text-secondary)" }}>
                <input
                  type="checkbox"
                  checked={isFilterable}
                  onChange={(e) => setIsFilterable(e.target.checked)}
                  style={{ width: "16px", height: "16px", accentColor: "#0284c7" }}
                />
                Dùng làm bộ lọc tìm kiếm
              </label>
            </div>

            {/* Select Options Manager */}
            {isSelect && (
              <div
                style={{
                  border: "1px solid var(--covie-border)",
                  borderRadius: "12px",
                  padding: "16px",
                  backgroundColor: "var(--covie-surface-muted)",
                  display: "grid",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)" }}>
                    Danh sách tùy chọn ({options.length})
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--covie-muted)" }}>Nhập giá trị và bấm Thêm</span>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
                  <div style={{ flex: 1 }}>
                    <Input
                      placeholder="Ví dụ: Size S, VietGAP, Nhiệt độ phòng..."
                      value={newOptionInput}
                      onChange={(e) => setNewOptionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddOption();
                        }
                      }}
                      size="sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddOption}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "8px 14px",
                      borderRadius: "6px",
                      backgroundColor: "#0284c7",
                      color: "#ffffff",
                      fontSize: "13px",
                      fontWeight: 600,
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    <Plus size={16} /> Thêm
                  </button>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", maxHeight: "140px", overflowY: "auto" }}>
                  {options.length === 0 ? (
                    <span style={{ fontSize: "12px", color: "var(--covie-muted)", fontStyle: "italic" }}>
                      Chưa có tùy chọn nào. Thêm tùy chọn để người bán có thể lựa chọn.
                    </span>
                  ) : (
                    options.map((opt, idx) => (
                      <span
                        key={idx}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          backgroundColor: "var(--covie-surface)",
                          border: "1px solid var(--covie-border-strong)",
                          padding: "4px 10px",
                          borderRadius: "20px",
                          fontSize: "13px",
                          color: "var(--covie-text)",
                        }}
                      >
                        {opt}
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(idx)}
                          style={{
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                            color: "var(--covie-muted)",
                            padding: 0,
                            display: "flex",
                          }}
                        >
                          <Trash size={14} />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <ModalFooter style={{ margin: "20px -24px -24px -24px" }}>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{
              padding: "10px 18px",
              borderRadius: "8px",
              border: "1px solid var(--covie-border-strong)",
              backgroundColor: "var(--covie-surface)",
              fontSize: "14px",
              fontWeight: 600,
              color: "var(--covie-text-secondary)",
              cursor: "pointer",
            }}
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: "10px 22px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "var(--covie-accent)",
              fontSize: "14px",
              fontWeight: 600,
              color: "#ffffff",
              cursor: saving ? "not-allowed" : "pointer",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? "Đang lưu..." : attribute ? "Lưu thay đổi" : "Tạo thuộc tính"}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
