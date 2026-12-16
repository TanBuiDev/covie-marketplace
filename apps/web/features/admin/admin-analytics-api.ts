import type { components } from "@covie/api-client";
import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";

export type AdminAnalyticsRangeDays = 7 | 30 | 90;

export type GeneratedAdminAnalyticsOverview =
  components["schemas"]["AdminAnalyticsOverviewResponse"];

export type DailyMetricBucket = Required<components["schemas"]["DailyMetricBucket"]>;
export type StatusBreakdownItem = Required<components["schemas"]["StatusBreakdownItem"]>;
export type TypeBreakdownItem = Required<components["schemas"]["TypeBreakdownItem"]>;
export type RecentOrderSummary = Required<components["schemas"]["RecentOrderSummary"]>;

/**
 * Runtime-normalized view of generated `AdminAnalyticsOverviewResponse` from `@covie/api-client`.
 * Fields explicitly nullable in backend contract (`profitVnd`, `trafficVisits`, `*DeltaPct`)
 * remain `number | null` so UI never invents fake numbers.
 */
export type AdminAnalyticsOverview = {
  [K in keyof Required<GeneratedAdminAnalyticsOverview>]: K extends
    | "profitVnd"
    | "trafficVisits"
    | "ordersDeltaPct"
    | "gmvDeltaPct"
    | "platformBillingRevenueDeltaPct"
    ? number | null
    : K extends "dailySeries"
      ? DailyMetricBucket[]
      : K extends "orderStatusBreakdown"
        ? StatusBreakdownItem[]
        : K extends "orderTypeBreakdown"
          ? TypeBreakdownItem[]
          : K extends "recentOrders"
            ? RecentOrderSummary[]
            : NonNullable<GeneratedAdminAnalyticsOverview[K]>;
};

export async function fetchAdminAnalyticsOverview(
  days: AdminAnalyticsRangeDays,
  _signal?: AbortSignal
): Promise<AdminAnalyticsOverview> {
  const response = await requestBrowserApi(
    "GET",
    `/api/v1/admin/analytics/overview?days=${days}`
  );
  if (!response.ok) {
    throw await readApiError(response);
  }
  return (await response.json()) as AdminAnalyticsOverview;
}

/**
 * Escapes CSV fields and defends against spreadsheet formula injection
 * (=, +, -, @, tab, CR) per Master Plan §7.3 & OrbynAdmin §B1.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildRecentOrdersCsv(orders: RecentOrderSummary[]): string {
  const header = ["Ma don", "Loai", "Trang thai", "Gian hang", "Gia tri (VND)", "Thoi gian (UTC)"];
  const lines = [header.map(escapeCsvCell).join(",")];
  for (const order of orders) {
    lines.push(
      [
        order.orderCode,
        order.orderType,
        order.status,
        order.merchantName,
        order.amountVnd,
        order.createdAt,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
