"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowClockwise,
  ArrowRight,
  CreditCard,
  CurrencyCircleDollar,
  DownloadSimple,
  Flag,
  Package,
  Receipt,
  ShieldCheck,
  Storefront,
  Users,
} from "@phosphor-icons/react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { DisplayId } from "@/components/ui/display-id";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard, type StatDeltaType } from "@/components/ui/stat-card";
import { StatusChip, type StatusTone } from "@/components/ui/status-chip";
import { CovieApiError } from "@/lib/api/api-error";
import {
  buildRecentOrdersCsv,
  downloadCsvFile,
  fetchAdminAnalyticsOverview,
  type AdminAnalyticsOverview,
  type AdminAnalyticsRangeDays,
  type RecentOrderSummary,
} from "./admin-analytics-api";
import styles from "./admin-dashboard.module.css";

const AdminGmvAreaChart = dynamic(
  () => import("./charts/admin-analytics-charts").then((m) => m.AdminGmvAreaChart),
  { ssr: false, loading: () => <Skeleton variant="rounded" height={340} /> }
);

const AdminBreakdownBarChart = dynamic(
  () => import("./charts/admin-analytics-charts").then((m) => m.AdminBreakdownBarChart),
  { ssr: false, loading: () => <Skeleton variant="rounded" height={340} /> }
);

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;
}

function formatDelta(pct: number | null): { text?: string; type: StatDeltaType } {
  if (pct == null) return { text: undefined, type: "neutral" };
  const sign = pct > 0 ? "+" : "";
  return {
    text: `${sign}${pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`,
    type: pct > 0 ? "positive" : pct < 0 ? "negative" : "neutral",
  };
}

function orderStatusTone(status: string): StatusTone {
  if (status === "COMPLETED") return "success";
  if (status.includes("CANCEL") || status === "REJECTED_BY_SELLER" || status === "EXPIRED") return "error";
  if (status.includes("ISSUE") || status === "PENDING_CONFIRMATION") return "warning";
  return "info";
}

function formatLocalTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * CoVie Admin Operations Dashboard — OrbynAdmin (04-orbynadmin@6c2796f) visual & analytics composition
 * backed 100% by real PostgreSQL aggregates from `GET /api/v1/admin/analytics/overview`.
 * Zero fabricated datasets, zero mock transactions, zero fake profit/traffic zeros.
 */
export function AdminDashboard() {
  const [rangeDays, setRangeDays] = useState<AdminAnalyticsRangeDays>(30);
  const [data, setData] = useState<AdminAnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const loadAnalytics = useCallback(async (days: AdminAnalyticsRangeDays, isManual = false, signal?: AbortSignal) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const overview = await fetchAdminAnalyticsOverview(days, signal);
      setData(overview);
    } catch (cause) {
      if (signal?.aborted) return;
      if (cause instanceof CovieApiError) {
        setError({
          status: cause.status,
          message:
            cause.status === 403
              ? "Tài khoản hiện tại không có quyền quản trị để xem thống kê sàn."
              : cause.message || "Không thể tải dữ liệu phân tích từ máy chủ.",
        });
      } else {
        setError({ message: "Không thể kết nối máy chủ phân tích. Vui lòng thử lại." });
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void fetchAdminAnalyticsOverview(rangeDays, controller.signal)
      .then((overview) => {
        if (!active || controller.signal.aborted) return;
        setData(overview);
        setError(null);
      })
      .catch((cause) => {
        if (!active || controller.signal.aborted) return;
        if (cause instanceof CovieApiError) {
          setError({
            status: cause.status,
            message:
              cause.status === 403
                ? "Tài khoản hiện tại không có quyền quản trị để xem thống kê sàn."
                : cause.message || "Không thể tải dữ liệu phân tích từ máy chủ.",
          });
        } else {
          setError({ message: "Không thể kết nối máy chủ phân tích. Vui lòng thử lại." });
        }
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [rangeDays]);

  const handleExportCsv = () => {
    if (!data?.recentOrders.length) return;
    const csv = buildRecentOrdersCsv(data.recentOrders);
    downloadCsvFile(`covie-admin-orders-${data.rangeDays}d.csv`, csv);
  };

  const orderColumns = useMemo<ColumnDef<RecentOrderSummary, unknown>[]>(
    () => [
      {
        id: "orderCode",
        header: "Mã đơn",
        cell: ({ row }) => (
          <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Link
              href={`/admin/orders/${encodeURIComponent(row.original.id)}/history`}
              style={{ fontWeight: 700, color: "var(--covie-accent)", textDecoration: "none" }}
            >
              {row.original.orderCode}
            </Link>
            <DisplayId id={row.original.id} />
          </div>
        ),
      },
      {
        id: "merchantName",
        header: "Gian hàng",
        accessorKey: "merchantName",
      },
      {
        id: "orderType",
        header: "Loại",
        cell: ({ row }) => (row.original.orderType === "SERVICE" ? "Dịch vụ" : "Sản phẩm"),
      },
      {
        id: "amountVnd",
        header: "Giá trị",
        cell: ({ row }) => <span className="tabular-nums" style={{ fontWeight: 700 }}>{formatVnd(row.original.amountVnd)}</span>,
      },
      {
        id: "status",
        header: "Trạng thái",
        cell: ({ row }) => <StatusChip label={row.original.status} tone={orderStatusTone(row.original.status)} />,
      },
      {
        id: "createdAt",
        header: "Thời gian",
        cell: ({ row }) => <span className="tabular-nums">{formatLocalTimestamp(row.original.createdAt)}</span>,
      },
    ],
    []
  );

  const gmvDelta = formatDelta(data?.gmvDeltaPct ?? null);
  const billingDelta = formatDelta(data?.platformBillingRevenueDeltaPct ?? null);
  const ordersDelta = formatDelta(data?.ordersDeltaPct ?? null);

  return (
    <div className={styles.stack}>
      <header className={styles.header}>
        <div className={styles.headerInfo}>
          <h1 className={styles.title}>Tổng quan vận hành sàn</h1>
          <p className={styles.subtitle}>
            Số liệu thời gian thực từ cơ sở dữ liệu CoVie (múi giờ Asia/Ho_Chi_Minh)
          </p>
        </div>

        <div className={styles.controls}>
          <div className={styles.rangeGroup} role="group" aria-label="Chọn khoảng thời gian thống kê">
            {([7, 30, 90] as const).map((days) => (
              <Button
                key={days}
                type="button"
                variant={rangeDays === days ? "primary" : "ghost"}
                size="sm"
                aria-pressed={rangeDays === days}
                onClick={() => setRangeDays(days)}
              >
                {days} ngày
              </Button>
            ))}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={() => void loadAnalytics(rangeDays, true)}
            iconLeft={<ArrowClockwise size={15} weight="bold" aria-hidden="true" />}
          >
            Làm mới
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!data?.recentOrders.length}
            onClick={handleExportCsv}
            iconLeft={<DownloadSimple size={15} weight="bold" aria-hidden="true" />}
          >
            Xuất CSV đơn gần đây
          </Button>
        </div>
      </header>

      {error ? (
        <Alert
          tone="error"
          title={error.status === 403 ? "Không đủ quyền truy cập" : "Không thể tải bảng điều khiển"}
          action={
            error.status !== 403 ? (
              <Button type="button" variant="secondary" size="sm" onClick={() => void loadAnalytics(rangeDays, true)}>
                Thử lại
              </Button>
            ) : undefined
          }
        >
          {error.message}
        </Alert>
      ) : null}

      {/* PRIMARY KPI ROW */}
      <section className={styles.kpiGrid} aria-label="Chỉ số kinh doanh cốt lõi">
        <StatCard
          loading={loading}
          title="GMV đơn hàng hợp lệ"
          value={data ? formatVnd(data.gmvVnd) : "—"}
          delta={gmvDelta.text}
          deltaType={gmvDelta.type}
          subtext={
            data
              ? data.previousGmvVnd > 0
                ? `Kỳ trước: ${formatVnd(data.previousGmvVnd)}`
                : "Chưa có kỳ so sánh trước đó"
              : undefined
          }
          icon={<CurrencyCircleDollar size={20} weight="duotone" aria-hidden="true" />}
        />

        <StatCard
          loading={loading}
          title="Doanh thu thuê bao sàn (PAID)"
          value={data ? formatVnd(data.platformBillingRevenueVnd) : "—"}
          delta={billingDelta.text}
          deltaType={billingDelta.type}
          subtext="Ghi nhận từ hóa đơn Seller đã thanh toán"
          icon={<CreditCard size={20} weight="duotone" aria-hidden="true" />}
        />

        <StatCard
          loading={loading}
          title={`Đơn hàng (${rangeDays} ngày)`}
          value={data ? data.ordersCount.toLocaleString("vi-VN") : "—"}
          delta={ordersDelta.text}
          deltaType={ordersDelta.type}
          subtext={
            data
              ? data.previousOrdersCount > 0
                ? `Kỳ trước: ${data.previousOrdersCount.toLocaleString("vi-VN")} đơn`
                : "Không có đơn kỳ trước"
              : undefined
          }
          icon={<Package size={20} weight="duotone" aria-hidden="true" />}
        />

        <StatCard
          loading={loading}
          title="Gian hàng đang hoạt động"
          value={data ? `${data.activeMerchants.toLocaleString("vi-VN")} / ${data.totalMerchants.toLocaleString("vi-VN")}` : "—"}
          subtext="Trạng thái ACTIVE trên toàn hệ thống"
          icon={<Storefront size={20} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {/* SNAPSHOT & UN-SOURCED METRICS TRANSPARENCY ROW */}
      <section className={styles.snapshotGrid} aria-label="Ảnh chụp vận hành hiện tại">
        <Link href="/admin/users" className={styles.snapshotCard}>
          <span className={styles.snapshotLabel}>Tổng tài khoản người dùng</span>
          <span className={styles.snapshotValue}>{data ? data.totalUsers.toLocaleString("vi-VN") : "—"}</span>
          <span className={styles.snapshotHint}>Xem danh sách người dùng</span>
        </Link>

        <Link href="/admin/reports" className={styles.snapshotCard}>
          <span className={styles.snapshotLabel}>Hồ sơ kiểm duyệt đang mở</span>
          <span className={styles.snapshotValue}>{data ? data.openModerationCases.toLocaleString("vi-VN") : "—"}</span>
          <span className={styles.snapshotHint}>Hàng đợi báo cáo cần xử lý</span>
        </Link>

        <Link href="/admin/needs" className={styles.snapshotCard}>
          <span className={styles.snapshotLabel}>Nhu cầu cư dân đang mở</span>
          <span className={styles.snapshotValue}>{data ? data.activeNeeds.toLocaleString("vi-VN") : "—"}</span>
          <span className={styles.snapshotHint}>Trạng thái ACTIVE</span>
        </Link>

        <div className={styles.snapshotCard}>
          <span className={styles.snapshotLabel}>Lợi nhuận ròng / Lưu lượng web</span>
          <span className={styles.snapshotValue}>Chưa có dữ liệu</span>
          <span className={styles.snapshotHint}>Chưa kết nối sổ chi phí &amp; telemetry</span>
        </div>
      </section>

      {/* LAZY-LOADED RECHARTS VISUALIZATIONS */}
      {data ? (
        <div className={styles.chartsGrid}>
          <AdminGmvAreaChart series={data.dailySeries} rangeDays={data.rangeDays} />
          <AdminBreakdownBarChart
            statusBreakdown={data.orderStatusBreakdown}
            typeBreakdown={data.orderTypeBreakdown}
          />
        </div>
      ) : loading ? (
        <div className={styles.chartsGrid}>
          <Skeleton variant="rounded" height={340} />
          <Skeleton variant="rounded" height={340} />
        </div>
      ) : null}

      {/* RECENT REAL ORDERS TABLE */}
      <section className={styles.tableSection} aria-labelledby="admin-recent-orders-title">
        <div className={styles.sectionHeader}>
          <h2 id="admin-recent-orders-title" className={styles.sectionTitle}>
            Đơn hàng mới nhất trên sàn
          </h2>
          <Button
            href="/admin/orders"
            variant="ghost"
            size="sm"
            iconRight={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
          >
            Xem toàn bộ đơn hàng
          </Button>
        </div>

        <DataTable
          caption="Danh sách 10 đơn hàng mới nhất trên toàn sàn"
          columns={orderColumns}
          data={data?.recentOrders ?? []}
          getRowId={(row) => row.id}
          isLoading={loading}
          isError={Boolean(error && !data)}
          errorMessage={error?.message}
          onRetry={() => void loadAnalytics(rangeDays, true)}
          emptyTitle="Chưa có đơn hàng nào"
          emptyDescription="Đơn hàng thực tế từ cư dân sẽ tự động xuất hiện tại đây."
        />
      </section>

      {/* OPERATIONAL SHORTCUTS */}
      <section aria-label="Lối tắt vận hành ưu tiên">
        <div className={styles.shortcutsGrid}>
          <Link href="/admin/reports" className={styles.shortcutCard}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Flag size={20} weight="duotone" color="var(--covie-danger)" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>Báo cáo &amp; Kiểm duyệt</div>
                <div style={{ fontSize: "12px", color: "var(--covie-muted)" }}>Xử lý khiếu nại và vi phạm</div>
              </div>
            </div>
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>

          <Link href="/admin/billing" className={styles.shortcutCard}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Receipt size={20} weight="duotone" color="var(--covie-accent)" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>Đối soát thuê bao Seller</div>
                <div style={{ fontSize: "12px", color: "var(--covie-muted)" }}>Hóa đơn payOS &amp; cấp quyền</div>
              </div>
            </div>
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>

          <Link href="/admin/merchants" className={styles.shortcutCard}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <ShieldCheck size={20} weight="duotone" color="var(--covie-info)" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>Quản lý Gian hàng</div>
                <div style={{ fontSize: "12px", color: "var(--covie-muted)" }}>Phê duyệt &amp; trạng thái hoạt động</div>
              </div>
            </div>
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>

          <Link href="/admin/users" className={styles.shortcutCard}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Users size={20} weight="duotone" color="var(--covie-warning)" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>Người dùng &amp; Phân quyền</div>
                <div style={{ fontSize: "12px", color: "var(--covie-muted)" }}>Tài khoản cư dân và quản trị</div>
              </div>
            </div>
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {data ? (
        <div className={styles.metaBar}>
          <span>
            Phiên bản chỉ số: {data.metricVersion} · Độ đầy đủ: {data.dataCompleteness} · Múi giờ: {data.timezone}
          </span>
          <span>Cập nhật lúc: {formatLocalTimestamp(data.generatedAt)}</span>
        </div>
      ) : null}
    </div>
  );
}
