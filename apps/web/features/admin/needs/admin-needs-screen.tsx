"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowsClockwise,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  ChatCircleText,
  Clock,
  Eye,
  Flag,
  HandHeart,
  MagnifyingGlass,
  MapPin,
  Package,
  Storefront,
  User,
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
  fetchAdminNeedDetail,
  fetchAdminNeeds,
  type AdminNeedDetail,
  type AdminNeedFilters,
  type AdminNeedSummary,
} from "./admin-need-api";

function presentNeedStatus(status: string): { label: string; tone: AdminTone } {
  switch (status) {
    case "ACTIVE":
      return { label: "Đang mở", tone: "success" };
    case "FULFILLED":
      return { label: "Đã hoàn tất", tone: "info" };
    case "EXPIRED":
      return { label: "Đã hết hạn", tone: "neutral" };
    case "CANCELLED":
      return { label: "Đã hủy", tone: "error" };
    default:
      return { label: status, tone: "neutral" };
  }
}

export function AdminNeedsScreen() {
  const [items, setItems] = useState<AdminNeedSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters state
  const [filters, setFilters] = useState<AdminNeedFilters>({
    status: "",
    needType: "",
    q: "",
    sort: "CREATED_DESC",
  });
  const [draftQ, setDraftQ] = useState("");

  // Detail Modal state
  const [selectedNeedId, setSelectedNeedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminNeedDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchAdminNeeds(filters, page, pageSize);
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải danh sách nhu cầu.");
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
    if (!selectedNeedId) {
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
        const res = await fetchAdminNeedDetail(selectedNeedId!);
        if (isSubscribed) setDetail(res);
      } catch (err) {
        if (isSubscribed) {
          setDetailError(err instanceof Error ? err.message : "Không thể tải chi tiết.");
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
  }, [selectedNeedId]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setPage(0);
    setFilters((prev) => ({ ...prev, q: draftQ }));
  };

  const handleFilterChange = (key: keyof AdminNeedFilters, val: string) => {
    setPage(0);
    setFilters((prev) => ({ ...prev, [key]: val }));
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="admin-page-stack">
      <AdminPageHeader
        title="Cần mua & Nhu cầu cư dân"
        subtitle="Quản lý và tra cứu các bài đăng tìm kiếm sản phẩm, dịch vụ nội khu từ cư dân"
        icon={<HandHeart size={22} weight="duotone" />}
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
                placeholder="Tìm theo tiêu đề hoặc từ khóa nhu cầu..."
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
                { value: "ACTIVE", label: "Đang mở (ACTIVE)" },
                { value: "FULFILLED", label: "Đã hoàn tất (FULFILLED)" },
                { value: "EXPIRED", label: "Đã hết hạn (EXPIRED)" },
                { value: "CANCELLED", label: "Đã hủy (CANCELLED)" },
              ]}
              size="sm"
            />

            {/* Need Type Filter */}
            <SelectDropdown
              aria-label="Lọc theo loại tin"
              value={filters.needType || ""}
              onChange={(val) => handleFilterChange("needType", val)}
              options={[
                { value: "", label: "Tất cả loại tin" },
                { value: "PRODUCT", label: "Sản phẩm (PRODUCT)" },
                { value: "SERVICE", label: "Dịch vụ (SERVICE)" },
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
                  <TableHead>Tiêu đề nhu cầu</TableHead>
                  <TableHead>Cư dân đăng tin</TableHead>
                  <TableHead>Ngành hàng & Vùng</TableHead>
                  <TableHead align="center">SL yêu cầu</TableHead>
                  <TableHead align="center">Phản hồi shop</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Thời gian</TableHead>
                  <TableHead align="right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableLoading colSpan={8} count={5} />
                ) : items.length === 0 ? (
                  <TableEmpty colSpan={8} message="Không tìm thấy nhu cầu phù hợp" description="Hãy thử điều chỉnh bộ lọc hoặc từ khóa tìm kiếm." />
                ) : (
                  items.map((item) => {
                    const statusInfo = presentNeedStatus(item.requestStatus);
                    return (
                      <TableRow
                        key={item.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => setSelectedNeedId(item.id)}
                      >
                        <TableCell style={{ maxWidth: "260px" }}>
                          <div style={{ fontWeight: 600, color: "var(--covie-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={item.title}>
                            {item.title}
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--covie-muted)", display: "flex", gap: "6px", alignItems: "center", marginTop: "2px" }}>
                            <span
                              style={{
                                background: item.needType === "PRODUCT" ? "#f0fdf4" : "#eff6ff",
                                color: item.needType === "PRODUCT" ? "#166534" : "#1e40af",
                                padding: "1px 6px",
                                borderRadius: "4px",
                                fontWeight: 600,
                              }}
                            >
                              {item.needType === "PRODUCT" ? "Sản phẩm" : "Dịch vụ"}
                            </span>
                            <span>Bán kính: {item.searchRadiusMeters}m</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <User size={14} color="var(--covie-muted)" />
                            <span style={{ fontWeight: 500 }}>{item.buyerDisplayName}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>{item.categoryName}</div>
                          <div style={{ fontSize: "11px", color: "var(--covie-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                            <MapPin size={11} />
                            <span>{item.locationAreaName}</span>
                          </div>
                        </TableCell>
                        <TableCell align="center" style={{ fontWeight: 600 }}>
                          {item.requestedQuantity ?? "—"}
                        </TableCell>
                        <TableCell align="center">
                          <span
                            style={{
                              background: item.responseCount > 0 ? "#ecfdf5" : "#f1f5f9",
                              color: item.responseCount > 0 ? "#047857" : "#64748b",
                              padding: "2px 8px",
                              borderRadius: "999px",
                              fontWeight: 600,
                              fontSize: "12px",
                            }}
                          >
                            {item.responseCount} báo giá
                          </span>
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
                              setSelectedNeedId(item.id);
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
              Hiển thị {page * pageSize + 1} - {Math.min((page + 1) * pageSize, total)} trên tổng số {total} nhu cầu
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

      {/* Detail Modal / Drawer */}
      <Modal
        isOpen={Boolean(selectedNeedId)}
        onClose={() => setSelectedNeedId(null)}
        title="Hồ sơ nhu cầu cư dân"
        size="lg"
      >
        <div>
          {loadingDetail ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--covie-muted)" }}>
              <ArrowsClockwise size={24} className="animate-spin" style={{ margin: "0 auto 8px" }} />
              <p>Đang tải chi tiết nhu cầu…</p>
            </div>
          ) : detailError ? (
            <div style={{ padding: "20px", textAlign: "center", color: "var(--covie-danger)" }}>
              <p>{detailError}</p>
            </div>
          ) : detail ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Top Summary Card */}
              <div style={{ background: "var(--covie-surface-muted)", padding: "14px", borderRadius: "8px", border: "1px solid var(--covie-border)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                  <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--covie-text)" }}>{detail.title}</h4>
                  <AdminStatusChip label={presentNeedStatus(detail.requestStatus).label} tone={presentNeedStatus(detail.requestStatus).tone} />
                </div>
                {detail.description && (
                  <p style={{ margin: "8px 0 0", fontSize: "13px", color: "var(--covie-text-secondary)", lineHeight: 1.5 }}>
                    {detail.description}
                  </p>
                )}
              </div>

              {/* Attributes Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px", fontSize: "13px" }}>
                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Người đăng tin</span>
                  <strong style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                    <User size={14} color="var(--covie-accent)" />
                    {detail.buyerDisplayName}
                  </strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Ngành hàng</span>
                  <strong style={{ marginTop: "2px", display: "block" }}>{detail.categoryName}</strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Khu vực áp dụng</span>
                  <strong style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                    <MapPin size={14} color="var(--covie-info)" />
                    {detail.locationAreaName} (Bán kính: {detail.searchRadiusMeters}m)
                  </strong>
                </div>

                <div>
                  <span style={{ color: "var(--covie-muted)", display: "block", fontSize: "11px", textTransform: "uppercase" }}>Thời gian hết hạn</span>
                  <strong style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                    <Clock size={14} color="var(--covie-muted)" />
                    {formatAdminDate(detail.expiresAt)}
                  </strong>
                </div>
              </div>

              {/* Merchant Responses Section */}
              <div style={{ marginTop: "8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
                    <Storefront size={18} color="var(--covie-accent)" />
                    <span>Danh sách cửa hàng gửi phản hồi ({detail.responses.length})</span>
                  </h4>
                </div>

                {detail.responses.length === 0 ? (
                  <div style={{ background: "var(--covie-surface-muted)", padding: "16px", borderRadius: "8px", border: "1px dashed var(--covie-border-strong)", textAlign: "center", color: "var(--covie-muted)", fontSize: "13px" }}>
                    Chưa có cửa hàng nào gửi báo giá hoặc phản hồi cho tin này.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {detail.responses.map((resp) => (
                      <div
                        key={resp.id}
                        style={{
                          background: "var(--covie-surface)",
                          border: "1px solid var(--covie-border)",
                          borderRadius: "8px",
                          padding: "12px 14px",
                          fontSize: "13px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ color: "var(--covie-text)", display: "flex", alignItems: "center", gap: "6px" }}>
                            <Storefront size={15} color="var(--covie-info)" />
                            {resp.merchantName} ({resp.merchantLocationName})
                          </strong>
                          <span
                            style={{
                              background: resp.responseStatus === "ACTIVE" ? "#f0fdf4" : "#f1f5f9",
                              color: resp.responseStatus === "ACTIVE" ? "#166534" : "#64748b",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              fontSize: "11px",
                              fontWeight: 600,
                            }}
                          >
                            {resp.responseStatus === "ACTIVE" ? "Đang mở" : "Đã rút lại"}
                          </span>
                        </div>
                        {resp.note && (
                          <p style={{ margin: "6px 0 0", color: "var(--covie-text-secondary)", fontSize: "12px", background: "var(--covie-surface-muted)", padding: "6px 8px", borderRadius: "4px" }}>
                            <ChatCircleText size={14} style={{ display: "inline", marginRight: "4px" }} />
                            {resp.note}
                          </p>
                        )}
                        <div style={{ fontSize: "11px", color: "var(--covie-muted)", marginTop: "6px" }}>
                          Thời gian gửi: {formatAdminDate(resp.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <ModalFooter style={{ margin: "20px -24px -24px -24px", justifyContent: "space-between" }}>
          <Link
            href="/admin/reports"
            className="admin-button admin-button--secondary"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#e11d48" }}
          >
            <Flag size={14} />
            <span>Báo cáo sai phạm</span>
          </Link>
          <button
            type="button"
            className="admin-button admin-button--secondary"
            onClick={() => setSelectedNeedId(null)}
          >
            Đóng
          </button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
