"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowsClockwise,
  CaretLeft,
  CaretRight,
  Clock,
  Eye,
  Globe,
  MagnifyingGlass,
  MapPin,
  Package,
  Storefront,
  Truck,
  X,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { SearchInput } from "@/components/ui/input";
import {
  AdminPageHeader,
  AdminStatusChip,
  AdminSurface,
  formatAdminDate,
  formatAdminMoney,
  type AdminTone,
} from "../admin-ui";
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
import {
  fetchAdminShopDetail,
  fetchAdminShops,
  type AdminShopDetail,
  type AdminShopFilters,
  type AdminShopSummary,
} from "./admin-shop-api";

function presentLocationStatus(status: string): { label: string; tone: AdminTone } {
  switch (status) {
    case "ACTIVE":
      return { label: "Đang hoạt động", tone: "success" };
    case "INACTIVE":
      return { label: "Ngừng hoạt động", tone: "neutral" };
    default:
      return { label: status, tone: "neutral" };
  }
}

export function AdminShopsScreen() {
  const [items, setItems] = useState<AdminShopSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters state
  const [filters, setFilters] = useState<AdminShopFilters>({
    status: "",
    q: "",
    sort: "CREATED_DESC",
  });
  const [draftQ, setDraftQ] = useState("");

  // Detail Modal state
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminShopDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchAdminShops(filters, page, pageSize);
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải danh sách điểm bán.");
    } finally {
      setLoading(false);
    }
  }, [filters, page, pageSize]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  // Load detail when selected
  useEffect(() => {
    let isSubscribed = true;
    if (!selectedShopId) {
      const timer = setTimeout(() => {
        if (isSubscribed) setDetail(null);
      }, 0);
      return () => {
        isSubscribed = false;
        clearTimeout(timer);
      };
    }
    async function loadDetail() {
      try {
        setLoadingDetail(true);
        setDetailError(null);
        const res = await fetchAdminShopDetail(selectedShopId!);
        if (isSubscribed) setDetail(res);
      } catch (err) {
        if (isSubscribed) {
          setDetailError(err instanceof Error ? err.message : "Không thể tải chi tiết điểm bán.");
        }
      } finally {
        if (isSubscribed) setLoadingDetail(false);
      }
    }
    const timer = setTimeout(() => {
      if (isSubscribed) void loadDetail();
    }, 0);
    return () => {
      isSubscribed = false;
      clearTimeout(timer);
    };
  }, [selectedShopId]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setPage(0);
    setFilters((prev) => ({ ...prev, q: draftQ }));
  };

  const handleFilterChange = (key: keyof AdminShopFilters, val: string) => {
    setPage(0);
    setFilters((prev) => ({ ...prev, [key]: val }));
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="admin-page-stack">
      <AdminPageHeader
        title="Cửa hàng & Điểm bán"
        subtitle="Quản trị danh sách các chi nhánh, kho hàng và điểm giao nhận của các gian hàng nội khu"
        icon={<Storefront size={22} weight="duotone" />}
        action={
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <AdminStatusChip label="Hệ thống vận hành" tone="success" />
            <button
              type="button"
              className="admin-button admin-button--secondary"
              onClick={() => void loadData()}
              disabled={loading}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <ArrowsClockwise size={15} className={loading ? "animate-spin" : ""} />
              <span>Làm mới</span>
            </button>
          </div>
        }
      />

      {/* Filter and Search Bar */}
      <AdminSurface>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", justifyContent: "space-between" }}>
          <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: "8px", flex: "1 1 300px", maxWidth: "500px" }}>
            <div style={{ flex: 1 }}>
              <SearchInput
                placeholder="Tìm theo tên cửa hàng hoặc địa chỉ..."
                value={draftQ}
                onChange={(e) => setDraftQ(e.target.value)}
                onSearch={() => handleSearchSubmit()}
                clearable
                onClear={() => { setDraftQ(""); setFilters(prev => ({ ...prev, q: "", page: 0 })); }}
                size="sm"
              />
            </div>
            <Button variant="primary" size="sm" type="submit">
              Tìm
            </Button>
          </form>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
            {/* Status Filter */}
            <SelectDropdown
              aria-label="Lọc theo trạng thái"
              value={filters.status || ""}
              onChange={(val) => handleFilterChange("status", val)}
              options={[
                { value: "", label: "Tất cả trạng thái" },
                { value: "ACTIVE", label: "Đang hoạt động (ACTIVE)" },
                { value: "INACTIVE", label: "Ngừng hoạt động (INACTIVE)" },
              ]}
              size="sm"
            />

            {/* Sort Filter */}
            <SelectDropdown
              aria-label="Sắp xếp"
              value={filters.sort || "CREATED_DESC"}
              onChange={(val) => handleFilterChange("sort", val)}
              options={[
                { value: "CREATED_DESC", label: "Mới nhất trước" },
                { value: "CREATED_ASC", label: "Cũ nhất trước" },
                { value: "UPDATED_DESC", label: "Cập nhật mới nhất" },
              ]}
              size="sm"
            />
          </div>
        </div>
      </AdminSurface>

      {/* Main Table Content */}
      <AdminSurface>
        {error ? (
          <div style={{ padding: "20px", textAlign: "center", color: "var(--covie-danger)" }}>
            <p>{error}</p>
            <button type="button" className="admin-button admin-button--secondary" onClick={() => void loadData()}>
              Thử lại
            </button>
          </div>
        ) : (
          <TableContainer className="admin-table-scroll">
            <Table className="admin-data-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Tên điểm bán</TableHead>
                  <TableHead>Đối tác chủ quản</TableHead>
                  <TableHead>Địa chỉ & Phân khu</TableHead>
                  <TableHead>Phương thức hỗ trợ</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Ngày tạo</TableHead>
                  <TableHead align="right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableLoading colSpan={7} count={5} />
                ) : items.length === 0 ? (
                  <TableEmpty colSpan={7} message="Không tìm thấy điểm bán phù hợp" description="Hãy thử điều chỉnh bộ lọc hoặc từ khóa tìm kiếm." />
                ) : (
                  items.map((item) => {
                    const statusInfo = presentLocationStatus(item.locationStatus);
                    return (
                      <TableRow
                        key={item.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => setSelectedShopId(item.id)}
                      >
                        <TableCell style={{ fontWeight: 600, color: "var(--covie-text)" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span
                              style={{
                                width: "32px",
                                height: "32px",
                                borderRadius: "8px",
                                background: "var(--covie-subtle)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: "var(--covie-info)",
                                flexShrink: 0,
                              }}
                            >
                              <Storefront size={18} weight="duotone" />
                            </span>
                            <div>
                              <div>{item.name}</div>
                              <div style={{ fontSize: "11px", color: "var(--covie-muted)", fontFamily: "monospace" }}>
                                {item.id.slice(0, 8)}…
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <strong style={{ color: "var(--covie-text-secondary)" }}>{item.merchantName}</strong>
                        </TableCell>
                        <TableCell style={{ maxWidth: "260px" }}>
                          <div style={{ color: "var(--covie-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={item.addressText}>
                            {item.addressText}
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--covie-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                            <MapPin size={11} />
                            <span>{item.locationAreaName}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            {item.pickupEnabled && (
                              <span style={{ background: "var(--covie-brand-subtle)", color: "#166534", padding: "1px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: 600 }}>
                                Nhận tại shop
                              </span>
                            )}
                            {item.sellerDeliveryEnabled && (
                              <span style={{ background: "var(--covie-info-bg)", color: "#1e40af", padding: "1px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: 600 }}>
                                Giao hàng
                              </span>
                            )}
                            {item.serviceEnabled && (
                              <span style={{ background: "#fdf4ff", color: "#86198f", padding: "1px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: 600 }}>
                                Dịch vụ
                              </span>
                            )}
                            {!item.pickupEnabled && !item.sellerDeliveryEnabled && !item.serviceEnabled && (
                              <span style={{ color: "var(--covie-muted)", fontSize: "12px" }}>—</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <AdminStatusChip label={statusInfo.label} tone={statusInfo.tone} />
                        </TableCell>
                        <TableCell style={{ color: "var(--covie-muted)", fontSize: "12px" }}>
                          {formatAdminDate(item.createdAt)}
                        </TableCell>
                        <TableCell align="right">
                          <button
                            type="button"
                            className="admin-button admin-button--secondary"
                            style={{ padding: "4px 8px", fontSize: "12px" }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedShopId(item.id);
                            }}
                          >
                            <Eye size={14} style={{ marginRight: "4px" }} />
                            Chi tiết
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* Pagination */}
        {total > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "16px", paddingTop: "14px", borderTop: "1px solid var(--covie-border)" }}>
            <span style={{ fontSize: "12px", color: "var(--covie-muted)" }}>
              Hiển thị {page * pageSize + 1} - {Math.min((page + 1) * pageSize, total)} trên tổng số {total} điểm bán
            </span>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                type="button"
                className="admin-button admin-button--secondary"
                disabled={page === 0 || loading}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <CaretLeft size={14} />
                <span>Trước</span>
              </button>
              <span style={{ display: "flex", alignItems: "center", padding: "0 8px", fontSize: "12px", fontWeight: 600 }}>
                {page + 1} / {totalPages || 1}
              </span>
              <button
                type="button"
                className="admin-button admin-button--secondary"
                disabled={page >= totalPages - 1 || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                <span>Sau</span>
                <CaretRight size={14} />
              </button>
            </div>
          </div>
        )}
      </AdminSurface>

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(selectedShopId)}
        onClose={() => setSelectedShopId(null)}
        title="Chi tiết Cửa hàng & Điểm bán"
        size="lg"
      >
        <div>
          {loadingDetail ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--covie-muted)" }}>
              <ArrowsClockwise size={24} className="animate-spin" style={{ margin: "0 auto 8px" }} />
              <p>Đang tải thông tin điểm bán…</p>
            </div>
          ) : detailError ? (
            <div style={{ padding: "20px", textAlign: "center", color: "var(--covie-danger)" }}>
              <p>{detailError}</p>
            </div>
          ) : detail ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ background: "var(--covie-surface-muted)", padding: "14px", borderRadius: "8px", border: "1px solid var(--covie-border)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--covie-text)" }}>{detail.name}</h4>
                    <div style={{ fontSize: "12px", color: "var(--covie-muted)", marginTop: "4px" }}>
                      Gian hàng: <strong style={{ color: "var(--covie-text)" }}>{detail.merchantName}</strong>
                    </div>
                  </div>
                  <AdminStatusChip label={presentLocationStatus(detail.locationStatus).label} tone={presentLocationStatus(detail.locationStatus).tone} />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px", fontSize: "13px" }}>
                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Địa chỉ hoạt động</span>
                  <strong style={{ marginTop: "2px", display: "block" }}>{detail.addressText}</strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Phân khu quy hoạch</span>
                  <strong style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                    <MapPin size={14} color="var(--covie-accent)" />
                    {detail.locationAreaName}
                  </strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Đơn hàng tối thiểu</span>
                  <strong style={{ marginTop: "2px", display: "block" }}>
                    {detail.minimumDeliveryOrder ? formatAdminMoney(detail.minimumDeliveryOrder, detail.currencyCode) : "Không yêu cầu"}
                  </strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Múi giờ / Ghim vị trí</span>
                  <strong style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                    <Globe size={14} color="var(--covie-info)" />
                    {detail.timezone} ({detail.pinSource})
                  </strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Ngày tạo</span>
                  <strong style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                    <Clock size={14} color="var(--covie-muted)" />
                    {formatAdminDate(detail.createdAt)}
                  </strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Lần cập nhật cuối</span>
                  <strong style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                    <Clock size={14} color="var(--covie-muted)" />
                    {formatAdminDate(detail.updatedAt)}
                  </strong>
                </div>
              </div>

              {/* Capabilities */}
              <div style={{ marginTop: "6px" }}>
                <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase", marginBottom: "6px" }}>
                  Hình thức phục vụ hỗ trợ
                </span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", background: detail.pickupEnabled ? "#f0fdf4" : "#f1f5f9", padding: "8px 12px", borderRadius: "6px", fontSize: "13px" }}>
                    <Package size={16} color={detail.pickupEnabled ? "#166534" : "#94a3b8"} />
                    <span style={{ fontWeight: 500, color: detail.pickupEnabled ? "#166534" : "#64748b" }}>
                      Khách đến lấy hàng (Pickup): {detail.pickupEnabled ? "Bật" : "Tắt"}
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "6px", background: detail.sellerDeliveryEnabled ? "#eff6ff" : "#f1f5f9", padding: "8px 12px", borderRadius: "6px", fontSize: "13px" }}>
                    <Truck size={16} color={detail.sellerDeliveryEnabled ? "#1e40af" : "#94a3b8"} />
                    <span style={{ fontWeight: 500, color: detail.sellerDeliveryEnabled ? "#1e40af" : "#64748b" }}>
                      Người bán tự giao (Delivery): {detail.sellerDeliveryEnabled ? "Bật" : "Tắt"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <ModalFooter style={{ margin: "20px -24px -24px -24px", justifyContent: "space-between" }}>
          {detail ? (
            <Link
              href="/admin/merchants"
              className="admin-button admin-button--secondary"
              style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px" }}
            >
              <Storefront size={14} />
              <span>Xem hồ sơ Người bán</span>
            </Link>
          ) : <span />}
          <button
            type="button"
            className="admin-button admin-button--secondary"
            onClick={() => setSelectedShopId(null)}
          >
            Đóng
          </button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
