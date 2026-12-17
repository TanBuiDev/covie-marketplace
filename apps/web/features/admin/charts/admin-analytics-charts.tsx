"use client";

import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Table as TableIcon, ChartLineUp } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type {
  DailyMetricBucket,
  StatusBreakdownItem,
  TypeBreakdownItem,
} from "../admin-analytics-api";
import styles from "./admin-analytics-charts.module.css";

function formatCompactVnd(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} tỷ`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

function formatFullVnd(value: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

function statusDisplayName(status: string): string {
  switch (status) {
    case "COMPLETED":
      return "Hoàn tất";
    case "PENDING_CONFIRMATION":
      return "Chờ xác nhận";
    case "CONFIRMED":
      return "Đã xác nhận";
    case "OUT_FOR_DELIVERY":
      return "Đang giao";
    case "READY_FOR_PICKUP":
      return "Chờ nhận tại điểm";
    case "AWAITING_BUYER_CONFIRMATION":
      return "Chờ khách xác nhận";
    case "CANCELLED_BEFORE_CONFIRMATION":
    case "CANCELLED_BY_BUYER_AFTER_CONFIRMATION":
    case "CANCELLED_BY_SELLER_AFTER_CONFIRMATION":
      return "Đã hủy";
    case "REJECTED_BY_SELLER":
      return "Từ chối";
    case "EXPIRED":
      return "Hết hạn";
    default:
      return status;
  }
}

/**
 * Ported & hardened from 04-orbynadmin@6c2796f (revenue-area-chart.tsx):
 * - Uses unique instance gradient IDs via React `useId()` (no SVG ID collisions).
 * - Displays VND formatted in vi-VN over Asia/Ho_Chi_Minh daily buckets.
 * - Explicitly separates marketplace GMV from recognized platform billing revenue.
 * - Provides accessible tabular data view toggle.
 */
export function AdminGmvAreaChart({
  series,
  rangeDays,
}: {
  series: DailyMetricBucket[];
  rangeDays: number;
}) {
  const uid = useId().replace(/:/g, "");
  const gmvGradientId = `covie-gmv-${uid}`;
  const billingGradientId = `covie-billing-${uid}`;
  const [showTable, setShowTable] = useState(false);

  const hasActivity = series.some((d) => d.gmvVnd > 0 || d.platformBillingRevenueVnd > 0 || d.ordersCount > 0);

  return (
    <section className={styles.chartCard} aria-labelledby={`gmv-chart-title-${uid}`}>
      <div className={styles.chartHeader}>
        <div>
          <h2 id={`gmv-chart-title-${uid}`} className={styles.chartTitle}>
            GMV đơn hàng &amp; Doanh thu thuê bao ({rangeDays} ngày)
          </h2>
          <p className={styles.chartSubtitle}>
            Tổng hợp theo ngày (Asia/Ho_Chi_Minh). GMV tách biệt hoàn toàn với doanh thu thuê bao sàn.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowTable((v) => !v)}
          iconLeft={
            showTable ? (
              <ChartLineUp size={15} weight="bold" aria-hidden="true" />
            ) : (
              <TableIcon size={15} weight="bold" aria-hidden="true" />
            )
          }
        >
          {showTable ? "Xem biểu đồ" : "Xem bảng số liệu"}
        </Button>
      </div>

      <div className={styles.legendRow} aria-label="Chú giải biểu đồ">
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: "var(--covie-chart-1)" }} aria-hidden="true" />
          GMV đơn hợp lệ (₫)
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: "var(--covie-chart-2)" }} aria-hidden="true" />
          Doanh thu thuê bao PAID (₫)
        </span>
      </div>

      {!hasActivity ? (
        <div className={styles.emptyChart}>
          Chưa phát sinh giao dịch hoặc hóa đơn PAID trong {rangeDays} ngày qua.
        </div>
      ) : showTable ? (
        <div className={styles.altTableWrap}>
          <table className={styles.altTable}>
            <thead>
              <tr>
                <th scope="col">Ngày</th>
                <th scope="col">Số đơn</th>
                <th scope="col">GMV (₫)</th>
                <th scope="col">Doanh thu thuê bao (₫)</th>
              </tr>
            </thead>
            <tbody>
              {series.map((bucket) => (
                <tr key={bucket.date}>
                  <td className="tabular-nums">{bucket.date}</td>
                  <td className="tabular-nums">{bucket.ordersCount.toLocaleString("vi-VN")}</td>
                  <td className="tabular-nums">{formatFullVnd(bucket.gmvVnd)}</td>
                  <td className="tabular-nums">{formatFullVnd(bucket.platformBillingRevenueVnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={styles.chartBody} role="img" aria-label={`Biểu đồ GMV và doanh thu thuê bao ${rangeDays} ngày`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id={gmvGradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--covie-chart-1)" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="var(--covie-chart-1)" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={billingGradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--covie-chart-2)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--covie-chart-2)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--covie-chart-grid)" />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--covie-muted)", fontSize: 12 }}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={formatCompactVnd}
                tickLine={false}
                axisLine={false}
                width={54}
                tick={{ fill: "var(--covie-muted)", fontSize: 12 }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--covie-surface-elevated)",
                  borderColor: "var(--covie-border)",
                  borderRadius: "10px",
                  color: "var(--covie-text)",
                  fontSize: "13px",
                }}
                formatter={(value, name) => [
                  formatFullVnd(Number(value ?? 0)),
                  name === "gmvVnd" ? "GMV đơn hợp lệ" : "Doanh thu thuê bao PAID",
                ]}
                labelFormatter={(label) => `Ngày ${String(label)}`}
              />
              <Area
                type="monotone"
                dataKey="gmvVnd"
                stroke="var(--covie-chart-1)"
                strokeWidth={2}
                fill={`url(#${gmvGradientId})`}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="platformBillingRevenueVnd"
                stroke="var(--covie-chart-2)"
                strokeWidth={2}
                fill={`url(#${billingGradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

/**
 * Ported & hardened from 04-orbynadmin@6c2796f (category-bar-chart.tsx):
 * Displays real order breakdown by status or type with true percentage denominator.
 */
export function AdminBreakdownBarChart({
  statusBreakdown,
  typeBreakdown,
}: {
  statusBreakdown: StatusBreakdownItem[];
  typeBreakdown: TypeBreakdownItem[];
}) {
  const uid = useId().replace(/:/g, "");
  const [mode, setMode] = useState<"status" | "type">("status");

  const data =
    mode === "status"
      ? statusBreakdown.slice(0, 6).map((row) => ({
          label: statusDisplayName(row.status),
          count: row.count,
          sharePct: row.sharePct,
        }))
      : typeBreakdown.map((row) => ({
          label: row.type === "SERVICE" ? "Dịch vụ" : "Sản phẩm",
          count: row.count,
          sharePct: row.sharePct,
        }));

  return (
    <section className={styles.chartCard} aria-labelledby={`breakdown-title-${uid}`}>
      <div className={styles.chartHeader}>
        <div>
          <h2 id={`breakdown-title-${uid}`} className={styles.chartTitle}>
            Cơ cấu đơn hàng
          </h2>
          <p className={styles.chartSubtitle}>Tỷ trọng thực theo tổng đơn trong kỳ</p>
        </div>
        <div role="group" aria-label="Chuyển kiểu phân bổ" style={{ display: "inline-flex", gap: "4px" }}>
          <Button
            type="button"
            variant={mode === "status" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMode("status")}
          >
            Trạng thái
          </Button>
          <Button
            type="button"
            variant={mode === "type" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMode("type")}
          >
            Loại đơn
          </Button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className={styles.emptyChart}>Chưa có đơn hàng nào trong khoảng thời gian đã chọn.</div>
      ) : (
        <div className={styles.chartBody} role="img" aria-label="Biểu đồ cơ cấu đơn hàng">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
              <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="var(--covie-chart-grid)" />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="label"
                tickLine={false}
                axisLine={false}
                width={118}
                tick={{ fill: "var(--covie-text-secondary)", fontSize: 12 }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--covie-surface-elevated)",
                  borderColor: "var(--covie-border)",
                  borderRadius: "10px",
                  color: "var(--covie-text)",
                  fontSize: "13px",
                }}
                formatter={(value, _name, item) => {
                  const pct = (item?.payload as { sharePct?: number } | undefined)?.sharePct ?? 0;
                  return [`${Number(value ?? 0).toLocaleString("vi-VN")} đơn (${pct}%)`, "Số lượng"];
                }}
              />
              <Bar dataKey="count" fill="var(--covie-chart-1)" barSize={26} radius={[0, 6, 6, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
