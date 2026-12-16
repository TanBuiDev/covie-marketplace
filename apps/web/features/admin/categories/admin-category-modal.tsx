"use client";

import React, { useState, useEffect } from "react";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import type {
  AdminCategorySummary,
  CategoryCatalogType,
  CategoryStatus,
} from "./admin-category-api";

export type CategoryFormItem = {
  id: string;
  name: string;
  slug?: string;
  catalogType: CategoryCatalogType;
  parentId?: string | null;
  status?: CategoryStatus;
  sortOrder?: number;
};

interface AdminCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: {
    name: string;
    slug?: string;
    catalogType: CategoryCatalogType;
    parentId?: string | null;
    status?: CategoryStatus;
    sortOrder: number;
  }) => Promise<void>;
  category?: CategoryFormItem | null;
  parentCategory?: CategoryFormItem | null;
  allCategories: AdminCategorySummary[];
  saving?: boolean;
}

export function AdminCategoryModal({
  isOpen,
  onClose,
  onSave,
  category,
  parentCategory,
  allCategories,
  saving = false,
}: AdminCategoryModalProps) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [catalogType, setCatalogType] = useState<CategoryCatalogType>("PRODUCT");
  const [parentId, setParentId] = useState<string | null>(null);
  const [status, setStatus] = useState<CategoryStatus>("ACTIVE");
  const [sortOrder, setSortOrder] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (category) {
        setName(category.name);
        setSlug(category.slug || "");
        setCatalogType(category.catalogType);
        setParentId(category.parentId ?? null);
        setStatus(category.status || "ACTIVE");
        setSortOrder(category.sortOrder ?? 1);
      } else {
        setName("");
        setSlug("");
        setCatalogType(parentCategory ? parentCategory.catalogType : "PRODUCT");
        setParentId(parentCategory ? parentCategory.id : null);
        setStatus("ACTIVE");
        setSortOrder(1);
      }
      setError(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [category, parentCategory, isOpen]);

  if (!isOpen) return null;

  const handleNameChange = (val: string) => {
    setName(val);
    if (!category) {
      const generatedSlug = val
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      setSlug(generatedSlug);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Vui lòng nhập tên danh mục.");
      return;
    }
    try {
      setError(null);
      await onSave({
        name: name.trim(),
        slug: slug.trim() || undefined,
        catalogType,
        parentId: parentId || null,
        status,
        sortOrder,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Đã có lỗi xảy ra.";
      setError(msg);
    }
  };

  // Filter root categories for parent selection
  const rootCategories = allCategories.filter(
    (c) => c.parentId === null && (!category || c.id !== category.id)
  );

  const modalTitle = category
    ? "Chỉnh sửa danh mục"
    : parentCategory
    ? `Thêm danh mục con (${parentCategory.name})`
    : "Thêm ngành hàng gốc";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle="Cấu trúc phân cấp phục vụ tìm kiếm & đăng bài"
      size="md"
    >
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "grid", gap: "16px" }}>
          {error && <Alert tone="error">{error}</Alert>}

            <Input
              label="Tên danh mục"
              required
              id="category-name"
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Ví dụ: Bánh ngọt & Tráng miệng"
            />

            <Input
              label="Đường dẫn tĩnh (Slug)"
              id="category-slug"
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="banh-ngot-trang-mieng"
              inputClassName="font-mono"
            />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)", marginBottom: "6px" }}>
                  Loại danh mục
                </label>
                <SelectDropdown
                  value={catalogType}
                  onChange={(val) => setCatalogType(val as CategoryCatalogType)}
                  options={[
                    { value: "PRODUCT", label: "Sản phẩm (PRODUCT)" },
                    { value: "SERVICE", label: "Dịch vụ (SERVICE)" },
                    { value: "BOTH", label: "Cả hai (BOTH)" },
                  ]}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)", marginBottom: "6px" }}>
                  Trạng thái
                </label>
                <SelectDropdown
                  value={status}
                  onChange={(val) => setStatus(val as CategoryStatus)}
                  options={[
                    { value: "ACTIVE", label: "Hoạt động (ACTIVE)" },
                    { value: "INACTIVE", label: "Tạm ẩn (INACTIVE)" },
                  ]}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)", marginBottom: "6px" }}>
                Danh mục cha (Trực thuộc)
              </label>
              <SelectDropdown
                value={parentId || ""}
                onChange={(val) => setParentId(val || null)}
                options={[
                  { value: "", label: "-- Là ngành hàng gốc (Không có cha) --" },
                  ...rootCategories.map((rc) => ({
                    value: rc.id,
                    label: `${rc.name} (${rc.catalogType})`,
                  })),
                ]}
              />
            </div>

            <Input
              label="Thứ tự sắp xếp"
              id="category-sort-order"
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
              min={0}
            />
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
              {saving ? "Đang lưu..." : category ? "Cập nhật" : "Tạo danh mục"}
            </button>
          </ModalFooter>
        </form>
    </Modal>
  );
}
