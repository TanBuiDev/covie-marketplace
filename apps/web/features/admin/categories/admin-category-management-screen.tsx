"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Folder,
  FolderPlus,
  Plus,
  PencilSimple,
  Trash,
  CaretRight,
  CaretDown,
  MagnifyingGlass,
  CheckCircle,
  Tag,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import {
  fetchAdminCategories,
  fetchAdminCategoryDetail,
  createAdminCategory,
  updateAdminCategory,
  deleteAdminCategory,
  createCategoryAttribute,
  updateCategoryAttribute,
  deleteCategoryAttribute,
  type AdminCategorySummary,
  type AdminCategoryDetail,
  type CategoryAttributeDefinition,
  type CategoryCatalogType,
  type CategoryStatus,
} from "./admin-category-api";
import { AdminCategoryModal, type CategoryFormItem } from "./admin-category-modal";
import { AdminAttributeModal } from "./admin-attribute-modal";
import { SearchInput } from "@/components/ui/input";
import { AlertDialog } from "@/components/ui/alert-dialog";
import {
  TableContainer,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";

export function AdminCategoryManagementScreen() {
  const [categories, setCategories] = useState<AdminCategorySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminCategoryDetail | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modals state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryFormItem | null>(null);
  const [parentForNewCategory, setParentForNewCategory] = useState<CategoryFormItem | null>(null);
  const [isAttributeModalOpen, setIsAttributeModalOpen] = useState(false);
  const [editingAttribute, setEditingAttribute] = useState<CategoryAttributeDefinition | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
  }>({
    open: false,
    title: "",
    description: "",
    confirmLabel: "Xóa",
    onConfirm: async () => {},
  });

  // Load all categories
  const loadCategories = async (preserveSelectedId?: string) => {
    try {
      setLoading(true);
      const list = await fetchAdminCategories();
      setCategories(list);

      // Auto-expand all root categories by default
      const rootIds = list.filter((c) => c.parentId === null).map((c) => c.id);
      setExpandedIds((prev) => new Set([...Array.from(prev), ...rootIds]));

      const targetId = preserveSelectedId || selectedId || (list.length > 0 ? list[0]?.id : null);
      if (targetId) {
        setSelectedId(targetId);
        await loadDetail(targetId);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể tải danh sách danh mục.";
      setActionMessage({ type: "error", text: msg });
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id: string) => {
    try {
      setLoadingDetail(true);
      const detail = await fetchAdminCategoryDetail(id);
      setSelectedDetail(detail);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể tải chi tiết danh mục.";
      setActionMessage({ type: "error", text: msg });
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCategories();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleSelectCategory = (id: string) => {
    setSelectedId(id);
    loadDetail(id);
  };

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Hierarchy grouping
  const { rootNodes, childrenMap } = useMemo(() => {
    const roots: AdminCategorySummary[] = [];
    const map = new Map<string, AdminCategorySummary[]>();

    const filtered = categories.filter((c) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
    });

    for (const cat of filtered) {
      if (!cat.parentId) {
        roots.push(cat);
      } else {
        const list = map.get(cat.parentId) || [];
        list.push(cat);
        map.set(cat.parentId, list);
      }
    }

    return { rootNodes: roots, childrenMap: map };
  }, [categories, searchQuery]);

  // Actions
  const handleOpenAddRoot = () => {
    setEditingCategory(null);
    setParentForNewCategory(null);
    setIsCategoryModalOpen(true);
  };

  const handleOpenAddChild = () => {
    if (!selectedDetail) return;
    setEditingCategory(null);
    setParentForNewCategory(selectedDetail);
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = () => {
    if (!selectedDetail) return;
    setEditingCategory(selectedDetail);
    setParentForNewCategory(null);
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (data: {
    name: string;
    slug?: string;
    catalogType: CategoryCatalogType;
    parentId?: string | null;
    status?: CategoryStatus;
    sortOrder: number;
  }) => {
    setSaving(true);
    try {
      if (editingCategory) {
        await updateAdminCategory(editingCategory.id, data);
        setActionMessage({ type: "success", text: `Đã cập nhật danh mục '${data.name}' thành công.` });
        await loadCategories(editingCategory.id);
      } else {
        const created = await createAdminCategory(data);
        setActionMessage({ type: "success", text: `Đã tạo danh mục mới '${data.name}' thành công.` });
        await loadCategories(created.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = () => {
    if (!selectedDetail) return;
    setConfirmDialog({
      open: true,
      title: "Xác nhận xóa danh mục",
      description: `Bạn có chắc chắn muốn xóa danh mục '${selectedDetail.name}'? Thao tác này không thể hoàn tác nếu danh mục chưa có sản phẩm liên kết.`,
      confirmLabel: "Xóa danh mục",
      onConfirm: async () => {
        try {
          setLoading(true);
          await deleteAdminCategory(selectedDetail.id);
          setActionMessage({ type: "success", text: `Đã xóa danh mục '${selectedDetail.name}' thành công.` });
          setSelectedId(null);
          setSelectedDetail(null);
          setConfirmDialog((prev) => ({ ...prev, open: false }));
          await loadCategories();
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Không thể xóa danh mục.";
          setActionMessage({ type: "error", text: msg });
        } finally {
          setLoading(false);
        }
      },
    });
  };

  // Attribute Actions
  const handleOpenAddAttribute = () => {
    setEditingAttribute(null);
    setIsAttributeModalOpen(true);
  };

  const handleOpenEditAttribute = (attr: CategoryAttributeDefinition) => {
    setEditingAttribute(attr);
    setIsAttributeModalOpen(true);
  };

  const handleSaveAttribute = async (data: {
    name: string;
    attributeKey: string;
    dataType: CategoryAttributeDefinition["dataType"];
    isRequired: boolean;
    isFilterable: boolean;
    sortOrder: number;
    options: string[];
  }) => {
    if (!selectedId) return;
    setSaving(true);
    try {
      if (editingAttribute) {
        await updateCategoryAttribute(editingAttribute.id, {
          name: data.name,
          attributeKey: data.attributeKey,
          dataType: data.dataType,
          isRequired: data.isRequired,
          isFilterable: data.isFilterable,
          sortOrder: data.sortOrder,
        });
        setActionMessage({ type: "success", text: `Đã cập nhật thuộc tính '${data.name}'.` });
      } else {
        await createCategoryAttribute(selectedId, data);
        setActionMessage({ type: "success", text: `Đã thêm thuộc tính '${data.name}' vào danh mục.` });
      }
      await loadDetail(selectedId);
      // Refresh count in tree list
      const list = await fetchAdminCategories();
      setCategories(list);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAttribute = (attr: CategoryAttributeDefinition) => {
    if (!selectedId) return;
    setConfirmDialog({
      open: true,
      title: "Xác nhận xóa thuộc tính",
      description: `Bạn có chắc chắn muốn xóa thuộc tính '${attr.name}'?`,
      confirmLabel: "Xóa thuộc tính",
      onConfirm: async () => {
        try {
          await deleteCategoryAttribute(attr.id);
          setActionMessage({ type: "success", text: `Đã xóa thuộc tính '${attr.name}'.` });
          setConfirmDialog((prev) => ({ ...prev, open: false }));
          await loadDetail(selectedId);
          const list = await fetchAdminCategories();
          setCategories(list);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Không thể xóa thuộc tính.";
          setActionMessage({ type: "error", text: msg });
        }
      },
    });
  };

  const getDataTypeLabel = (type: CategoryAttributeDefinition["dataType"]) => {
    switch (type) {
      case "TEXT":
        return { label: "Văn bản", bg: "var(--covie-subtle)", color: "var(--covie-text-secondary)" };
      case "NUMBER":
        return { label: "Số lượng", bg: "var(--covie-info-bg)", color: "var(--covie-info)" };
      case "BOOLEAN":
        return { label: "Có / Không", bg: "var(--covie-warning-bg)", color: "var(--covie-warning)" };
      case "SINGLE_SELECT":
        return { label: "Chọn 1", bg: "var(--covie-brand-subtle)", color: "var(--covie-accent)" };
      case "MULTI_SELECT":
        return { label: "Chọn nhiều", bg: "#f3e8ff", color: "#7e22ce" };
      default:
        return { label: type, bg: "var(--covie-subtle)", color: "var(--covie-text-secondary)" };
    }
  };

  return (
    <div className="ws-archetype-table">
      {/* Top Banner Message */}
      {actionMessage && (
        <div
          style={{
            padding: "12px 18px",
            borderRadius: "10px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            backgroundColor: actionMessage.type === "success" ? "#ecfdf5" : "#fef2f2",
            border: `1px solid ${actionMessage.type === "success" ? "#a7f3d0" : "#fecaca"}`,
            color: actionMessage.type === "success" ? "#065f46" : "#991b1b",
            fontSize: "14px",
            fontWeight: 500,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <CheckCircle size={20} />
            <span>{actionMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            style={{ border: "none", background: "transparent", cursor: "pointer", color: "inherit", fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Master-Detail Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "360px minmax(0, 1fr)",
          gap: "24px",
          alignItems: "start",
        }}
      >
        {/* Left Column: Category Tree */}
        <div
          style={{
            backgroundColor: "var(--covie-surface)",
            borderRadius: "16px",
            border: "1px solid var(--covie-border)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "18px 20px",
              borderBottom: "1px solid var(--covie-border)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--covie-text)" }}>Cây Ngành hàng</h2>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--covie-muted)" }}>
                {categories.length} danh mục khả dụng
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenAddRoot}
              title="Thêm ngành hàng gốc"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 12px",
                borderRadius: "8px",
                backgroundColor: "#0284c7",
                color: "#ffffff",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <FolderPlus size={16} /> Thêm gốc
            </button>
          </div>

          {/* Search Box */}
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--covie-border)" }}>
            <SearchInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm danh mục..."
              clearable
              onClear={() => setSearchQuery("")}
              size="sm"
            />
          </div>

          {/* Tree list */}
          <div style={{ maxHeight: "calc(100vh - 280px)", overflowY: "auto", padding: "8px" }}>
            {loading ? (
              <div style={{ padding: "32px", textAlign: "center", color: "var(--covie-muted)", fontSize: "13px" }}>
                <ArrowsClockwise size={20} className="spin" style={{ marginBottom: "8px" }} />
                <div>Đang tải danh mục...</div>
              </div>
            ) : rootNodes.length === 0 ? (
              <div style={{ padding: "32px", textAlign: "center", color: "var(--covie-muted)", fontSize: "13px" }}>
                Không tìm thấy danh mục phù hợp.
              </div>
            ) : (
              rootNodes.map((root) => {
                const children = childrenMap.get(root.id) || [];
                const hasChildren = children.length > 0;
                const isExpanded = expandedIds.has(root.id);
                const isSelected = selectedId === root.id;

                return (
                  <div key={root.id} style={{ marginBottom: "2px" }}>
                    {/* Root Node */}
                    <div
                      onClick={() => handleSelectCategory(root.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        cursor: "pointer",
                        backgroundColor: isSelected ? "var(--covie-brand-subtle)" : "transparent",
                        color: isSelected ? "var(--covie-accent)" : "var(--covie-text)",
                        fontWeight: isSelected ? 700 : 500,
                        fontSize: "14px",
                        transition: "background 0.15s ease",
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => toggleExpand(root.id, e)}
                        style={{
                          border: "none",
                          background: "transparent",
                          padding: "2px",
                          display: "flex",
                          cursor: "pointer",
                          color: "var(--covie-muted)",
                          visibility: hasChildren ? "visible" : "hidden",
                        }}
                      >
                        {isExpanded ? <CaretDown size={14} /> : <CaretRight size={14} />}
                      </button>

                      <Folder size={18} color={isSelected ? "var(--covie-accent)" : "var(--covie-muted)"} weight="fill" />

                      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {root.name}
                      </span>

                      {root.attributeCount > 0 && (
                        <span
                          title={`${root.attributeCount} thuộc tính`}
                          style={{
                            fontSize: "11px",
                            padding: "2px 6px",
                            borderRadius: "10px",
                            backgroundColor: isSelected ? "var(--covie-brand-subtle)" : "var(--covie-subtle)",
                            color: isSelected ? "var(--covie-accent)" : "var(--covie-muted)",
                            fontWeight: 600,
                          }}
                        >
                          {root.attributeCount} tt
                        </span>
                      )}
                    </div>

                    {/* Children Nodes */}
                    {hasChildren && isExpanded && (
                      <div style={{ paddingLeft: "26px", borderLeft: "1px dashed var(--covie-border-strong)", marginLeft: "18px" }}>
                        {children.map((child) => {
                          const isChildSelected = selectedId === child.id;
                          return (
                            <div
                              key={child.id}
                              onClick={() => handleSelectCategory(child.id)}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "8px 12px",
                                borderRadius: "6px",
                                cursor: "pointer",
                                backgroundColor: isChildSelected ? "var(--covie-brand-subtle)" : "transparent",
                                color: isChildSelected ? "var(--covie-accent)" : "var(--covie-text-secondary)",
                                fontWeight: isChildSelected ? 700 : 400,
                                fontSize: "13px",
                                margin: "2px 0",
                              }}
                            >
                              <Tag size={14} color={isChildSelected ? "var(--covie-accent)" : "var(--covie-muted)"} />
                              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {child.name}
                              </span>

                              {child.attributeCount > 0 && (
                                <span
                                  title={`${child.attributeCount} thuộc tính`}
                                  style={{
                                    fontSize: "11px",
                                    padding: "1px 6px",
                                    borderRadius: "10px",
                                    backgroundColor: isChildSelected ? "var(--covie-brand-subtle)" : "var(--covie-subtle)",
                                    color: isChildSelected ? "var(--covie-accent)" : "var(--covie-muted)",
                                    fontWeight: 600,
                                  }}
                                >
                                  {child.attributeCount} tt
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Selected Category Details & Attributes */}
        <div style={{ display: "grid", gap: "20px" }}>
          {selectedDetail ? (
            <>
              {/* Category Overview Card */}
              <div
                style={{
                  backgroundColor: "var(--covie-surface)",
                  borderRadius: "16px",
                  border: "1px solid var(--covie-border)",
                  padding: "24px",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  display: "grid",
                  gap: "16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                      <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 700, color: "var(--covie-text)" }}>
                        {selectedDetail.name}
                      </h1>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: "6px",
                          backgroundColor: selectedDetail.status === "ACTIVE" ? "#ecfdf5" : "#fef2f2",
                          color: selectedDetail.status === "ACTIVE" ? "#047857" : "#b91c1c",
                        }}
                      >
                        {selectedDetail.status === "ACTIVE" ? "Hoạt động" : "Tạm ẩn"}
                      </span>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: "6px",
                          backgroundColor: "var(--covie-subtle)",
                          color: "var(--covie-text-secondary)",
                        }}
                      >
                        {selectedDetail.catalogType === "PRODUCT"
                          ? "Sản phẩm"
                          : selectedDetail.catalogType === "SERVICE"
                          ? "Dịch vụ"
                          : "Cả hai"}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "13px", color: "var(--covie-muted)" }}>
                      <span>
                        Mã đường dẫn: <code style={{ backgroundColor: "var(--covie-surface-muted)", padding: "2px 6px", borderRadius: "4px" }}>{selectedDetail.slug}</code>
                      </span>
                      <span>•</span>
                      <span>Thứ tự: {selectedDetail.sortOrder}</span>
                      {selectedDetail.parentId && (
                        <>
                          <span>•</span>
                          <span>Danh mục con</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={handleOpenAddChild}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "8px 14px",
                        borderRadius: "8px",
                        backgroundColor: "var(--covie-brand-subtle)",
                        color: "var(--covie-accent)",
                        border: "1px solid var(--covie-brand-border)",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      <Plus size={16} /> Thêm danh mục con
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenEditCategory}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "8px 14px",
                        borderRadius: "8px",
                        backgroundColor: "var(--covie-surface)",
                        color: "var(--covie-text-secondary)",
                        border: "1px solid var(--covie-border-strong)",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      <PencilSimple size={16} /> Chỉnh sửa
                    </button>

                    <button
                      type="button"
                      onClick={handleDeleteCategory}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "8px 14px",
                        borderRadius: "8px",
                        backgroundColor: "#fff1f2",
                        color: "#be123c",
                        border: "1px solid #fecdd3",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      <Trash size={16} /> Xóa
                    </button>
                  </div>
                </div>
              </div>

              {/* Attributes Management Card */}
              <div
                style={{
                  backgroundColor: "var(--covie-surface)",
                  borderRadius: "16px",
                  border: "1px solid var(--covie-border)",
                  padding: "24px",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  display: "grid",
                  gap: "16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--covie-text)" }}>
                      Thuộc tính ngành hàng ({selectedDetail.attributes?.length ?? 0})
                    </h2>
                    <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--covie-muted)" }}>
                      Định nghĩa các trường dữ liệu tùy biến người bán cần nhập khi đăng bán vào danh mục này
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenAddAttribute}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "8px 14px",
                      borderRadius: "8px",
                      backgroundColor: "#0284c7",
                      color: "#ffffff",
                      border: "none",
                      fontSize: "13px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <Plus size={16} /> Thêm thuộc tính
                  </button>
                </div>

                {/* Attributes Table */}
                {loadingDetail ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "var(--covie-muted)", fontSize: "14px" }}>
                    Đang nạp thuộc tính...
                  </div>
                ) : !selectedDetail.attributes || selectedDetail.attributes.length === 0 ? (
                  <div
                    style={{
                      padding: "36px 20px",
                      textAlign: "center",
                      backgroundColor: "var(--covie-surface-muted)",
                      borderRadius: "12px",
                      border: "1px dashed var(--covie-border-strong)",
                    }}
                  >
                    <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: 600, color: "var(--covie-text-secondary)" }}>
                      Chưa có thuộc tính nào được cấu hình
                    </p>
                    <p style={{ margin: "0 0 16px", fontSize: "13px", color: "var(--covie-muted)" }}>
                      Người bán đăng bài vào danh mục này sẽ chỉ cần nhập thông tin chung (Tiêu đề, Giá, Mô tả).
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenAddAttribute}
                      style={{
                        padding: "8px 16px",
                        borderRadius: "8px",
                        backgroundColor: "var(--covie-surface)",
                        border: "1px solid var(--covie-border-strong)",
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "var(--covie-info)",
                        cursor: "pointer",
                      }}
                    >
                      + Thêm thuộc tính đầu tiên
                    </button>
                  </div>
                ) : (
                  <TableContainer className="admin-table-scroll">
                    <Table className="admin-data-table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Tên thuộc tính</TableHead>
                          <TableHead>Mã key</TableHead>
                          <TableHead>Kiểu dữ liệu</TableHead>
                          <TableHead>Bắt buộc</TableHead>
                          <TableHead>Bộ lọc</TableHead>
                          <TableHead>Tùy chọn (Options)</TableHead>
                          <TableHead align="right">Thao tác</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(selectedDetail.attributes || []).map((attr) => {
                          const typeBadge = getDataTypeLabel(attr.dataType);
                          return (
                            <TableRow key={attr.id}>
                              <TableCell style={{ fontWeight: 600, color: "var(--covie-text)" }}>{attr.name}</TableCell>
                              <TableCell style={{ fontFamily: "monospace", color: "var(--covie-muted)" }}>
                                {attr.attributeKey}
                              </TableCell>
                              <TableCell>
                                <span
                                  style={{
                                    padding: "2px 8px",
                                    borderRadius: "6px",
                                    fontSize: "11px",
                                    fontWeight: 600,
                                    backgroundColor: typeBadge.bg,
                                    color: typeBadge.color,
                                  }}
                                >
                                  {typeBadge.label}
                                </span>
                              </TableCell>
                              <TableCell>
                                {attr.required ? (
                                  <span style={{ color: "var(--covie-danger)", fontWeight: 600 }}>Bắt buộc</span>
                                ) : (
                                  <span style={{ color: "var(--covie-muted)" }}>Tùy chọn</span>
                                )}
                              </TableCell>
                              <TableCell>
                                {attr.filterable ? (
                                  <span style={{ color: "var(--covie-info)", fontWeight: 600 }}>Có</span>
                                ) : (
                                  <span style={{ color: "var(--covie-muted)" }}>Không</span>
                                )}
                              </TableCell>
                              <TableCell>
                                {attr.options && attr.options.length > 0 ? (
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", maxWidth: "260px" }}>
                                    {attr.options.map((opt) => (
                                      <span
                                        key={opt.id}
                                        style={{
                                          padding: "1px 6px",
                                          borderRadius: "4px",
                                          backgroundColor: "var(--covie-subtle)",
                                          fontSize: "11px",
                                          color: "var(--covie-text-secondary)",
                                        }}
                                      >
                                        {opt.value}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span style={{ color: "#cbd5e1" }}>—</span>
                                )}
                              </TableCell>
                              <TableCell align="right">
                                <div style={{ display: "inline-flex", gap: "8px" }}>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditAttribute(attr)}
                                    title="Sửa thuộc tính"
                                    style={{
                                      border: "none",
                                      background: "transparent",
                                      cursor: "pointer",
                                      color: "var(--covie-muted)",
                                      padding: "4px",
                                    }}
                                  >
                                    <PencilSimple size={16} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAttribute(attr)}
                                    title="Xóa thuộc tính"
                                    style={{
                                      border: "none",
                                      background: "transparent",
                                      cursor: "pointer",
                                      color: "var(--covie-danger)",
                                      padding: "4px",
                                    }}
                                  >
                                    <Trash size={16} />
                                  </button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </div>

              {/* Subcategories List */}
              {selectedDetail.children && selectedDetail.children.length > 0 && (
                <div
                  style={{
                    backgroundColor: "var(--covie-surface)",
                    borderRadius: "16px",
                    border: "1px solid var(--covie-border)",
                    padding: "24px",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                    display: "grid",
                    gap: "12px",
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--covie-text)" }}>
                    Danh mục con trực thuộc ({selectedDetail.children.length})
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "10px" }}>
                    {selectedDetail.children.map((child) => (
                      <div
                        key={child.id}
                        onClick={() => handleSelectCategory(child.id)}
                        style={{
                          padding: "12px 14px",
                          borderRadius: "10px",
                          border: "1px solid var(--covie-border)",
                          backgroundColor: "var(--covie-surface-muted)",
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          transition: "all 0.15s ease",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--covie-text)" }}>{child.name}</div>
                          <div style={{ fontSize: "11px", color: "var(--covie-muted)" }}>{child.slug}</div>
                        </div>
                        <CaretRight size={14} color="var(--covie-muted)" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                padding: "80px 20px",
                textAlign: "center",
                backgroundColor: "var(--covie-surface)",
                borderRadius: "16px",
                border: "1px solid var(--covie-border)",
                color: "var(--covie-muted)",
              }}
            >
              <Folder size={48} color="#cbd5e1" style={{ marginBottom: "12px" }} />
              <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "var(--covie-text-secondary)" }}>
                Chọn một danh mục từ cây bên trái để xem và quản trị thuộc tính
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <AdminCategoryModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        onSave={handleSaveCategory}
        category={editingCategory}
        parentCategory={parentForNewCategory}
        allCategories={categories}
        saving={saving}
      />

      <AdminAttributeModal
        isOpen={isAttributeModalOpen}
        onClose={() => setIsAttributeModalOpen(false)}
        onSave={handleSaveAttribute}
        attribute={editingAttribute}
        saving={saving}
      />

      {/* Confirmation Dialog */}
      <AlertDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.description}
        variant="warning"
        cancelLabel="Hủy bỏ"
        confirmLabel={confirmDialog.confirmLabel ?? "Xác nhận xóa"}
        confirmLoading={loading}
        onConfirm={() => void confirmDialog.onConfirm()}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
