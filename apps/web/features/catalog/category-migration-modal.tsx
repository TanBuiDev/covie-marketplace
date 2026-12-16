"use client";

import React, { useState, useEffect } from "react";
import type { components } from "@covie/api-client";
import { ArrowRight, Warning, Check, ArrowsClockwise, Tag } from "@phosphor-icons/react";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { getCategoryDetail } from "./catalog-api";
import { SearchInput } from "@/components/ui/input";

type CategorySummary = components["schemas"]["CategorySummary"];
type CategoryDetail = components["schemas"]["CategoryDetail"];
type AttributeDefinition = components["schemas"]["AttributeDefinition"];

interface CategoryMigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCategoryId: string;
  currentCategoryName: string;
  currentDefinitions: AttributeDefinition[];
  categories: CategorySummary[];
  onConfirmMigration: (newCategory: CategoryDetail) => void;
}

export function CategoryMigrationModal({
  isOpen,
  onClose,
  currentCategoryId,
  currentCategoryName,
  currentDefinitions,
  categories,
  onConfirmMigration,
}: CategoryMigrationModalProps) {
  const [search, setSearch] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [newDetail, setNewDetail] = useState<CategoryDetail | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setSearch("");
      setSelectedCatId(null);
      setNewDetail(null);
      setFetchError(null);
    }
  }

  if (!isOpen) return null;

  const handleSelectNewCategory = async (catId: string) => {
    if (catId === currentCategoryId) return;
    setSelectedCatId(catId);
    setLoadingDetail(true);
    setFetchError(null);
    try {
      const detail = await getCategoryDetail(catId);
      setNewDetail(detail);
    } catch {
      setFetchError("Không thể tải thông tin thuộc tính của danh mục đã chọn.");
      setNewDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const filteredCategories = categories.filter((c) => {
    if (!c.id || c.id === currentCategoryId) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const catName = c.name?.toLowerCase() ?? "";
    const catSlug = c.slug?.toLowerCase() ?? "";
    return catName.includes(q) || catSlug.includes(q);
  });

  // Calculate attribute diff
  const oldKeys = new Set(currentDefinitions.map((d) => d.attributeKey).filter(Boolean));
  const newDefinitions = newDetail?.attributes ?? [];
  const newKeys = new Set(newDefinitions.map((d) => d.attributeKey).filter(Boolean));

  const preservedAttributes = currentDefinitions.filter((d) => d.attributeKey && newKeys.has(d.attributeKey));
  const removedAttributes = currentDefinitions.filter((d) => d.attributeKey && !newKeys.has(d.attributeKey));
  const addedAttributes = newDefinitions.filter((d) => d.attributeKey && !oldKeys.has(d.attributeKey));

  const handleConfirm = () => {
    if (!newDetail) return;
    onConfirmMigration(newDetail);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Chuyển đổi Ngành hàng & Danh mục"
      subtitle="Hệ thống sẽ đối soát và điều chỉnh các thuộc tính phù hợp với danh mục mới"
      size="lg"
    >
      <div style={{ display: "grid", gap: "20px" }}>
          {/* Current vs New Category Banner */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              alignItems: "center",
              gap: "16px",
              padding: "16px",
              borderRadius: "12px",
              backgroundColor: "var(--covie-surface-muted)",
              border: "1px solid var(--covie-border)",
            }}
          >
            <div>
              <div style={{ fontSize: "12px", color: "var(--covie-muted)", fontWeight: 600, textTransform: "uppercase" }}>
                Danh mục hiện tại
              </div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--covie-text)", marginTop: "4px" }}>
                {currentCategoryName}
              </div>
              <div style={{ fontSize: "12px", color: "var(--covie-muted)", marginTop: "2px" }}>
                {currentDefinitions.length} thuộc tính
              </div>
            </div>

            <ArrowRight size={20} color="var(--covie-muted)" />

            <div>
              <div style={{ fontSize: "12px", color: "var(--covie-info)", fontWeight: 600, textTransform: "uppercase" }}>
                Danh mục mới chuyển sang
              </div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: newDetail ? "#0369a1" : "#94a3b8", marginTop: "4px" }}>
                {newDetail ? newDetail.name : "Chưa chọn danh mục"}
              </div>
              <div style={{ fontSize: "12px", color: "var(--covie-muted)", marginTop: "2px" }}>
                {newDetail ? `${newDefinitions.length} thuộc tính` : "Chọn ở danh sách bên dưới"}
              </div>
            </div>
          </div>

          {/* Search & Select New Category */}
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)", marginBottom: "8px" }}>
              Chọn danh mục đích mới
            </label>
            <div style={{ marginBottom: "10px" }}>
              <SearchInput
                size="sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm danh mục..."
                clearable
                onClear={() => setSearch("")}
              />
            </div>

            <div
              style={{
                maxHeight: "180px",
                overflowY: "auto",
                border: "1px solid var(--covie-border)",
                borderRadius: "10px",
                padding: "6px",
                display: "grid",
                gap: "4px",
              }}
            >
              {filteredCategories.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "var(--covie-muted)", fontSize: "13px" }}>
                  Không tìm thấy danh mục phù hợp.
                </div>
              ) : (
                filteredCategories.map((c) => {
                  const isSelected = selectedCatId === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        if (c.id) void handleSelectNewCategory(c.id);
                      }}
                      style={{
                        padding: "8px 12px",
                        borderRadius: "6px",
                        cursor: "pointer",
                        backgroundColor: isSelected ? "#e0f2fe" : "transparent",
                        color: isSelected ? "#0369a1" : "#334155",
                        fontWeight: isSelected ? 600 : 400,
                        fontSize: "13px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <Tag size={14} color={isSelected ? "#0284c7" : "#94a3b8"} />
                        <span>{c.name}</span>
                      </div>
                      <span style={{ fontSize: "11px", color: isSelected ? "#0284c7" : "#94a3b8" }}>
                        {c.catalogType}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Loading or Error states */}
          {loadingDetail && (
            <div style={{ padding: "16px", textAlign: "center", color: "var(--covie-muted)", fontSize: "13px" }}>
              <ArrowsClockwise size={18} className="spin" style={{ marginRight: "6px", verticalAlign: "middle" }} />
              Đang tải thuộc tính danh mục mới...
            </div>
          )}

          {fetchError && (
            <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--covie-danger-bg)", color: "var(--covie-danger)", fontSize: "13px" }}>
              {fetchError}
            </div>
          )}

          {/* Comparison Breakdown */}
          {newDetail && !loadingDetail && (
            <div style={{ display: "grid", gap: "12px" }}>
              <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--covie-text)" }}>
                Bảng đối soát thay đổi thuộc tính:
              </div>

              {/* Preserved */}
              {preservedAttributes.length > 0 && (
                <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--covie-brand-subtle)", border: "1px solid var(--covie-brand-border)" }}>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--covie-accent)", marginBottom: "4px" }}>
                    ✓ Giữ nguyên giá trị ({preservedAttributes.length} thuộc tính):
                  </div>
                  <div style={{ fontSize: "13px", color: "#166534" }}>
                    {preservedAttributes.map((a) => a.name).join(", ")}
                  </div>
                </div>
              )}

              {/* Removed */}
              {removedAttributes.length > 0 && (
                <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "#fff1f2", border: "1px solid #fecdd3" }}>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "#be123c", marginBottom: "4px" }}>
                    ✕ Sẽ bị xóa bỏ do không còn ở danh mục mới ({removedAttributes.length} thuộc tính):
                  </div>
                  <div style={{ fontSize: "13px", color: "#9f1239" }}>
                    {removedAttributes.map((a) => a.name).join(", ")}
                  </div>
                </div>
              )}

              {/* Added */}
              {addedAttributes.length > 0 && (
                <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--covie-info-bg)", border: "1px solid var(--covie-info-border)" }}>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--covie-info)", marginBottom: "4px" }}>
                    + Thuộc tính mới cần bổ sung ({addedAttributes.length} thuộc tính):
                  </div>
                  <div style={{ fontSize: "13px", color: "#1e40af" }}>
                    {addedAttributes.map((a) => `${a.name}${a.required ? " (Bắt buộc)" : ""}`).join(", ")}
                  </div>
                </div>
              )}

              {/* Warning Notice */}
              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  alignItems: "flex-start",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  backgroundColor: "var(--covie-warning-bg)",
                  border: "1px solid #fef3c7",
                  fontSize: "12px",
                  color: "var(--covie-warning)",
                  lineHeight: "1.5",
                }}
              >
                <Warning size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
                <span>
                  Sau khi xác nhận chuyển đổi, form sẽ cập nhật danh mục và các thuộc tính tương ứng. Hãy hoàn thiện các thuộc tính bắt buộc của danh mục mới trước khi lưu.
                </span>
              </div>
            </div>
          )}
        </div>

        <ModalFooter style={{ margin: "20px -24px -24px -24px" }}>
          <button
            type="button"
            onClick={onClose}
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
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={!newDetail}
            onClick={handleConfirm}
            style={{
              padding: "10px 22px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "var(--covie-accent)",
              fontSize: "14px",
              fontWeight: 600,
              color: "#ffffff",
              cursor: !newDetail ? "not-allowed" : "pointer",
              opacity: !newDetail ? 0.6 : 1,
            }}
          >
            Xác nhận đổi danh mục
          </button>
        </ModalFooter>
    </Modal>
  );
}
