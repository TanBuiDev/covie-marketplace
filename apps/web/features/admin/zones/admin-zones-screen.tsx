"use client";

import { useEffect, useMemo, useState } from "react";
import {
  MagnifyingGlass,
  Plus,
  PencilSimple,
  TreeStructure,
  ToggleLeft,
  ToggleRight,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import {
  fetchAdminLocationAreas,
  createAdminLocationArea,
  updateAdminLocationArea,
  updateAdminLocationAreaStatus,
  type AdminLocationArea,
  type LocationAreaType,
  type LocationAreaStatus,
  type CreateLocationAreaInput,
  type UpdateLocationAreaInput,
} from "./admin-zone-api";
import { AdminZoneModal } from "./admin-zone-modal";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { SearchInput } from "@/components/ui/input";
import { AdminPageHeader, AdminStatusChip, AdminSurface } from "../admin-ui";
import {
  TableContainer,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableEmpty,
  TableLoading,
} from "@/components/ui/table";

const AREA_TYPE_LABELS: Record<LocationAreaType, { label: string; bg: string; text: string }> = {
  COMMUNITY: { label: "Cộng đồng / KĐT", bg: "var(--covie-info-bg)", text: "var(--covie-info)" },
  ZONE: { label: "Phân khu", bg: "var(--covie-brand-subtle)", text: "var(--covie-accent)" },
  CLUSTER: { label: "Cụm cư dân", bg: "#fefce8", text: "#a16207" },
  BUILDING: { label: "Tòa nhà", bg: "#fdf4ff", text: "#86198f" },
  WARD: { label: "Phường / Xã", bg: "var(--covie-surface-muted)", text: "var(--covie-text-secondary)" },
};

export function AdminZonesScreen() {
  const [areas, setAreas] = useState<AdminLocationArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<AdminLocationArea | null>(null);
  const [parentForNewArea, setParentForNewArea] = useState<AdminLocationArea | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAreas = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAdminLocationAreas();
      setAreas(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể tải danh sách khu vực.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        void loadAreas();
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const handleOpenCreateRoot = () => {
    setEditingArea(null);
    setParentForNewArea(null);
    setModalOpen(true);
  };

  const handleOpenCreateChild = (parent: AdminLocationArea) => {
    setEditingArea(null);
    setParentForNewArea(parent);
    setModalOpen(true);
  };

  const handleOpenEdit = (area: AdminLocationArea) => {
    setEditingArea(area);
    setParentForNewArea(null);
    setModalOpen(true);
  };

  const handleSaveModal = async (payload: CreateLocationAreaInput | UpdateLocationAreaInput) => {
    setIsSaving(true);
    try {
      if (editingArea) {
        await updateAdminLocationArea(editingArea.id, payload);
      } else {
        await createAdminLocationArea(payload as CreateLocationAreaInput);
      }
      await loadAreas();
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (area: AdminLocationArea) => {
    const nextStatus: LocationAreaStatus = area.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      setStatusUpdatingId(area.id);
      await updateAdminLocationAreaStatus(area.id, nextStatus);
      setAreas((prev) =>
        prev.map((item) => (item.id === area.id ? { ...item, status: nextStatus } : item))
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Cập nhật trạng thái thất bại.");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const filteredAreas = useMemo(() => {
    return areas.filter((area) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchName = area.name.toLowerCase().includes(query);
        const matchSlug = area.slug.toLowerCase().includes(query);
        const matchParent = area.parentName?.toLowerCase().includes(query);
        if (!matchName && !matchSlug && !matchParent) return false;
      }
      if (selectedType !== "ALL" && area.areaType !== selectedType) {
        return false;
      }
      if (selectedStatus !== "ALL" && area.status !== selectedStatus) {
        return false;
      }
      return true;
    });
  }, [areas, searchQuery, selectedType, selectedStatus]);

  // Statistics
  const stats = useMemo(() => {
    return {
      total: areas.length,
      active: areas.filter((a) => a.status === "ACTIVE").length,
      communities: areas.filter((a) => a.areaType === "COMMUNITY").length,
      buildings: areas.filter((a) => a.areaType === "BUILDING").length,
    };
  }, [areas]);

  return (
    <div className="ws-archetype-table">
      {/* Header */}
      <AdminPageHeader
        title="Khu vực & Phân vùng địa bàn"
        subtitle="Quản lý hệ sinh thái địa giới hành chính, cộng đồng cư dân, phân khu và tòa nhà kết nối"
        icon={<TreeStructure size={22} weight="duotone" />}
        action={
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <button
              type="button"
              onClick={loadAreas}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "8px",
                border: "1px solid var(--covie-border-strong)",
                backgroundColor: "var(--covie-surface)",
                fontSize: "14px",
                fontWeight: 600,
                color: "var(--covie-text-secondary)",
                cursor: "pointer",
              }}
            >
              <ArrowsClockwise size={16} /> Làm mới
            </button>
            <button
              type="button"
              onClick={handleOpenCreateRoot}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 18px",
                borderRadius: "8px",
                border: "none",
                backgroundColor: "#2563eb",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
              }}
            >
              <Plus size={18} weight="bold" /> Thêm khu vực mới
            </button>
          </div>
        }
      />

      {/* KPI Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
        <AdminSurface>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--covie-muted)", textTransform: "uppercase" }}>Tổng số phân vùng</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--covie-text)", marginTop: "4px" }}>{stats.total}</div>
        </AdminSurface>
        <AdminSurface>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--covie-muted)", textTransform: "uppercase" }}>Đang hoạt động</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--covie-accent)", marginTop: "4px" }}>{stats.active}</div>
        </AdminSurface>
        <AdminSurface>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--covie-muted)", textTransform: "uppercase" }}>Cộng đồng / KĐT</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--covie-info)", marginTop: "4px" }}>{stats.communities}</div>
        </AdminSurface>
        <AdminSurface>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--covie-muted)", textTransform: "uppercase" }}>Tòa nhà kết nối</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "#9333ea", marginTop: "4px" }}>{stats.buildings}</div>
        </AdminSurface>
      </div>

      {/* Main Table Surface */}
      <AdminSurface className="admin-table-surface" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: "calc(100dvh - 380px)", padding: 0 }}>
        {/* Filter Bar */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--covie-border)",
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", flex: 1, minWidth: "280px" }}>
            <div style={{ flex: 1, minWidth: "220px", maxWidth: "400px" }}>
              <SearchInput
                placeholder="Tìm theo tên, slug, trực thuộc..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                clearable
                onClear={() => setSearchQuery("")}
                size="md"
              />
            </div>

            <SelectDropdown
              value={selectedType}
              onChange={setSelectedType}
              options={[
                { value: "ALL", label: "Tất cả cấp bậc" },
                { value: "COMMUNITY", label: "Cộng đồng / KĐT" },
                { value: "ZONE", label: "Phân khu" },
                { value: "CLUSTER", label: "Cụm cư dân" },
                { value: "BUILDING", label: "Tòa nhà" },
                { value: "WARD", label: "Phường / Xã" },
              ]}
              className="admin-filter-dropdown"
              size="sm"
            />

            <SelectDropdown
              value={selectedStatus}
              onChange={setSelectedStatus}
              options={[
                { value: "ALL", label: "Tất cả trạng thái" },
                { value: "ACTIVE", label: "Đang hoạt động" },
                { value: "INACTIVE", label: "Tạm ngưng" },
                { value: "DELETED", label: "Đã xóa" },
              ]}
              className="admin-filter-dropdown"
              size="sm"
            />
          </div>

          <div style={{ fontSize: "13px", color: "var(--covie-muted)" }}>
            Hiển thị <strong>{filteredAreas.length}</strong> / {areas.length} khu vực
          </div>
        </div>

        {/* Content View */}
        {error ? (
          <div style={{ padding: "32px 24px", textAlign: "center", color: "var(--covie-danger)" }}>
            {error}
          </div>
        ) : (
          <TableContainer className="admin-table-scroll" style={{ flex: 1 }}>
            <Table className="admin-data-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Tên khu vực & Định danh</TableHead>
                  <TableHead>Cấp bậc</TableHead>
                  <TableHead>Trực thuộc (Khu vực cha)</TableHead>
                  <TableHead>Thứ tự</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead align="right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableLoading colSpan={6} count={4} />
                ) : filteredAreas.length === 0 ? (
                  <TableEmpty colSpan={6} message="Không tìm thấy khu vực nào phù hợp với bộ lọc." />
                ) : (
                  filteredAreas.map((item) => {
                    const typeMeta = AREA_TYPE_LABELS[item.areaType] || { label: item.areaType, bg: "var(--covie-subtle)", text: "var(--covie-text-secondary)" };
                    const isPending = statusUpdatingId === item.id;
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <TreeStructure size={18} style={{ color: "var(--covie-muted)", flexShrink: 0 }} />
                            <div>
                              <div style={{ fontWeight: 600, color: "var(--covie-text)" }}>{item.name}</div>
                              <div style={{ fontSize: "12px", color: "var(--covie-muted)", fontFamily: "monospace" }}>{item.slug}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 8px",
                              borderRadius: "6px",
                              fontSize: "12px",
                              fontWeight: 600,
                              backgroundColor: typeMeta.bg,
                              color: typeMeta.text,
                            }}
                          >
                            {typeMeta.label}
                          </span>
                        </TableCell>
                        <TableCell style={{ color: item.parentName ? "#334155" : "#94a3b8" }}>
                          {item.parentName ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              ↳ {item.parentName}
                            </span>
                          ) : (
                            "Gốc (Root)"
                          )}
                        </TableCell>
                        <TableCell style={{ color: "var(--covie-muted)" }}>
                          {item.sortOrder}
                        </TableCell>
                        <TableCell>
                          <AdminStatusChip
                            label={item.status === "ACTIVE" ? "Hoạt động" : item.status === "INACTIVE" ? "Tạm ngưng" : "Đã xóa"}
                            tone={item.status === "ACTIVE" ? "success" : item.status === "INACTIVE" ? "neutral" : "error"}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <div style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}>
                            <button
                              type="button"
                              onClick={() => handleOpenCreateChild(item)}
                              title="Thêm khu vực con trực thuộc"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                                padding: "6px 10px",
                                borderRadius: "6px",
                                border: "1px solid var(--covie-border-strong)",
                                backgroundColor: "var(--covie-surface)",
                                fontSize: "12px",
                                fontWeight: 600,
                                color: "var(--covie-text-secondary)",
                                cursor: "pointer",
                              }}
                            >
                              <Plus size={14} /> Thêm con
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              title="Chỉnh sửa thông tin"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                                padding: "6px 10px",
                                borderRadius: "6px",
                                border: "1px solid var(--covie-border-strong)",
                                backgroundColor: "var(--covie-surface)",
                                fontSize: "12px",
                                fontWeight: 600,
                                color: "var(--covie-info)",
                                cursor: "pointer",
                              }}
                            >
                              <PencilSimple size={14} /> Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(item)}
                              disabled={isPending}
                              title={item.status === "ACTIVE" ? "Tạm ngưng hoạt động" : "Kích hoạt lại"}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                                padding: "6px 10px",
                                borderRadius: "6px",
                                border: "1px solid var(--covie-border-strong)",
                                backgroundColor: item.status === "ACTIVE" ? "#fff7ed" : "#f0fdf4",
                                fontSize: "12px",
                                fontWeight: 600,
                                color: item.status === "ACTIVE" ? "#c2410c" : "#16a34a",
                                cursor: isPending ? "not-allowed" : "pointer",
                              }}
                            >
                              {item.status === "ACTIVE" ? (
                                <>
                                  <ToggleRight size={16} /> Tạm ngưng
                                </>
                              ) : (
                                <>
                                  <ToggleLeft size={16} /> Kích hoạt
                                </>
                              )}
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </AdminSurface>

      {/* Modal create / update */}
      <AdminZoneModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveModal}
        area={editingArea}
        parentArea={parentForNewArea}
        allAreas={areas}
        saving={isSaving}
      />

      <AlertDialog
        open={Boolean(errorMessage)}
        title="Thông báo lỗi"
        description={errorMessage ?? ""}
        variant="error"
        confirmLabel="Đóng"
        onClose={() => setErrorMessage(null)}
      />
    </div>
  );
}
