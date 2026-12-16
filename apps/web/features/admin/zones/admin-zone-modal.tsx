"use client";

import React, { useState, useEffect } from "react";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import type {
  AdminLocationArea,
  LocationAreaType,
  CreateLocationAreaInput,
  UpdateLocationAreaInput,
} from "./admin-zone-api";

interface AdminZoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: CreateLocationAreaInput | UpdateLocationAreaInput) => Promise<void>;
  area?: AdminLocationArea | null;
  parentArea?: AdminLocationArea | null;
  allAreas: AdminLocationArea[];
  saving?: boolean;
}

export function AdminZoneModal({
  isOpen,
  onClose,
  onSave,
  area,
  parentArea,
  allAreas,
  saving = false,
}: AdminZoneModalProps) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [areaType, setAreaType] = useState<LocationAreaType>("COMMUNITY");
  const [parentId, setParentId] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (area) {
        setName(area.name);
        setSlug(area.slug);
        setAreaType(area.areaType);
        setParentId(area.parentId ?? null);
        setSortOrder(area.sortOrder ?? 0);
      } else {
        setName("");
        setSlug("");
        setAreaType(parentArea ? (parentArea.areaType === "COMMUNITY" ? "ZONE" : "CLUSTER") : "COMMUNITY");
        setParentId(parentArea ? parentArea.id : null);
        setSortOrder(0);
      }
      setError(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [area, parentArea, isOpen]);

  if (!isOpen) return null;

  const handleNameChange = (val: string) => {
    setName(val);
    if (!area) {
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
      setError("Vui lòng nhập tên khu vực.");
      return;
    }
    if (!slug.trim()) {
      setError("Vui lòng nhập định danh slug.");
      return;
    }
    try {
      setError(null);
      await onSave({
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        areaType,
        parentId: parentId || null,
        sortOrder: Number(sortOrder) || 0,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Đã có lỗi xảy ra.";
      setError(msg);
    }
  };

  // List valid parents (exclude current item)
  const candidateParents = allAreas.filter((a) => !area || a.id !== area.id);

  const modalTitle = area
    ? "Chỉnh sửa khu vực"
    : parentArea
    ? `Thêm phân vùng con (${parentArea.name})`
    : "Thêm khu vực mới";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle="Phân cấp địa bàn phục vụ phân vùng cư dân & điều hướng"
      size="md"
    >
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {error && <Alert tone="error">{error}</Alert>}

            <Input
              label="Tên khu vực / phân vùng"
              required
              id="zone-name"
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="VD: Vinhomes Grand Park, Phân khu Rainbow, Tòa S1.01..."
            />

            <Input
              label="Mã định danh (Slug)"
              required
              id="zone-slug"
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="VD: vinhomes-grand-park, rainbow, s1-01..."
              inputClassName="font-mono"
            />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)", marginBottom: "6px" }}>
                  Cấp bậc / Loại hình
                </label>
                <SelectDropdown
                  value={areaType}
                  onChange={(val) => setAreaType(val as LocationAreaType)}
                  options={[
                    { value: "COMMUNITY", label: "Cộng đồng / KĐT (COMMUNITY)" },
                    { value: "ZONE", label: "Phân khu (ZONE)" },
                    { value: "CLUSTER", label: "Cụm cư dân (CLUSTER)" },
                    { value: "BUILDING", label: "Tòa nhà (BUILDING)" },
                    { value: "WARD", label: "Phường / Xã (WARD)" },
                  ]}
                />
              </div>

              <div>
                <Input
                  label="Thứ tự sắp xếp"
                  id="zone-sort-order"
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)", marginBottom: "6px" }}>
                Khu vực cha (Trực thuộc)
              </label>
              <SelectDropdown
                value={parentId || ""}
                onChange={(val) => setParentId(val ? val : null)}
                options={[
                  { value: "", label: "(Không có - Khu vực gốc)" },
                  ...candidateParents.map((candidate) => ({
                    value: candidate.id,
                    label: `${candidate.name} (${candidate.areaType})`,
                  })),
                ]}
              />
            </div>
          </div>

        <ModalFooter style={{ margin: "20px -24px -24px -24px" }}>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "1px solid var(--covie-border-strong)",
              backgroundColor: "var(--covie-surface)",
              color: "var(--covie-text-secondary)",
              fontSize: "14px",
              fontWeight: 600,
              cursor: saving ? "not-allowed" : "pointer",
            }}
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: "8px 20px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "var(--covie-accent)",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 600,
              cursor: saving ? "not-allowed" : "pointer",
              boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
            }}
          >
            {saving ? "Đang lưu..." : area ? "Cập nhật" : "Tạo mới"}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
