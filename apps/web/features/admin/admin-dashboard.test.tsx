import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { AdminDashboard } from "./admin-dashboard";
import { buildRecentOrdersCsv, escapeCsvCell } from "./admin-analytics-api";
import { CovieApiError } from "@/lib/api/api-error";

const fetchOverviewMock = vi.fn();

vi.mock("./admin-analytics-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./admin-analytics-api")>();
  return {
    ...actual,
    fetchAdminAnalyticsOverview: (...args: unknown[]) => fetchOverviewMock(...args),
  };
});

vi.mock("./charts/admin-analytics-charts", () => ({
  AdminGmvAreaChart: ({ rangeDays }: { rangeDays: number }) => (
    <div data-testid="mock-gmv-chart">GMV Chart {rangeDays}d</div>
  ),
  AdminBreakdownBarChart: () => <div data-testid="mock-breakdown-chart">Breakdown Chart</div>,
}));

const sampleOverview = {
  metricVersion: "v1",
  timezone: "Asia/Ho_Chi_Minh",
  rangeDays: 30,
  from: "2026-11-16T17:00:00Z",
  toExclusive: "2026-12-16T17:00:00Z",
  generatedAt: "2026-12-16T08:00:00Z",
  dataCompleteness: "COMPLETE",
  ordersCount: 42,
  previousOrdersCount: 0,
  ordersDeltaPct: null,
  gmvVnd: 12_500_000,
  previousGmvVnd: 10_000_000,
  gmvDeltaPct: 25.0,
  platformBillingRevenueVnd: 990_000,
  previousPlatformBillingRevenueVnd: 990_000,
  platformBillingRevenueDeltaPct: 0.0,
  totalUsers: 180,
  activeMerchants: 14,
  totalMerchants: 16,
  openModerationCases: 2,
  activeNeeds: 9,
  profitVnd: null,
  trafficVisits: null,
  dailySeries: [
    { date: "2026-12-16", ordersCount: 5, gmvVnd: 1_200_000, platformBillingRevenueVnd: 330_000 },
  ],
  orderStatusBreakdown: [{ status: "COMPLETED", count: 35, sharePct: 83.3 }],
  orderTypeBreakdown: [{ type: "PRODUCT", count: 30, sharePct: 71.4 }],
  recentOrders: [
    {
      id: "ord-001",
      orderCode: "CV-2026-0001",
      orderType: "PRODUCT",
      status: "COMPLETED",
      amountVnd: 250_000,
      merchantName: "Tiệm Bánh An Nhiên",
      createdAt: "2026-12-16T07:30:00Z",
    },
  ],
};

describe("AdminDashboard (OrbynAdmin + real backend overview)", () => {
  beforeEach(() => {
    fetchOverviewMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders real GMV separate from platform billing revenue, null profit/traffic, and recent orders", async () => {
    fetchOverviewMock.mockResolvedValueOnce(sampleOverview);

    render(<AdminDashboard />);

    expect(await screen.findByText("12.500.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("990.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("14 / 16")).toBeInTheDocument();
    expect(screen.getByText("Chưa có dữ liệu")).toBeInTheDocument();
    expect(screen.getByText("CV-2026-0001")).toBeInTheDocument();
    expect(screen.getByText("Tiệm Bánh An Nhiên")).toBeInTheDocument();
    expect(fetchOverviewMock).toHaveBeenCalledWith(30, expect.any(AbortSignal));
  });

  it("switches range days and refetches real backend overview", async () => {
    fetchOverviewMock.mockResolvedValue(sampleOverview);

    render(<AdminDashboard />);
    await screen.findByText("CV-2026-0001");

    fireEvent.click(screen.getByRole("button", { name: "7 ngày" }));
    await waitFor(() => {
      expect(fetchOverviewMock).toHaveBeenCalledWith(7, expect.any(AbortSignal));
    });
  });

  it("shows forbidden alert when API returns 403", async () => {
    fetchOverviewMock.mockRejectedValueOnce(new CovieApiError(403, "FORBIDDEN", "Admin only"));

    render(<AdminDashboard />);
    expect(await screen.findByText("Không đủ quyền truy cập")).toBeInTheDocument();
  });

  it("protects CSV export against spreadsheet formula injection", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-100")).toBe("'-100");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");

    const csv = buildRecentOrdersCsv([
      {
        id: "1",
        orderCode: "CV-1",
        orderType: "PRODUCT",
        status: "COMPLETED",
        amountVnd: 100000,
        merchantName: "=HYPERLINK(\"http://evil\")",
        createdAt: "2026-12-16T00:00:00Z",
      },
    ]);
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");
  });
});
