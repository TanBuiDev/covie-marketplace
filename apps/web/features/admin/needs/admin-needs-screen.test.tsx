import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminNeedsScreen } from "./admin-needs-screen";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/api-client", () => ({ requestBrowserApi: mocks.request }));

const needId = "33333333-3333-3333-3333-333333333333";

const mockNeedsPage = {
  content: [
    {
      id: needId,
      buyerUserId: "u1111111-1111-1111-1111-111111111111",
      buyerDisplayName: "Nguyễn Văn A",
      needType: "SERVICE",
      categoryId: "c1",
      categoryName: "Điện lạnh",
      title: "Cần tìm thợ sửa điều hòa Daikin",
      queryText: "sua dieu hoa",
      locationAreaName: "Vinhomes Grand Park, Tòa S1.01",
      requestStatus: "ACTIVE",
      responseCount: 1,
      expiresAt: "2026-10-25T10:00:00Z",
      createdAt: "2026-10-20T10:00:00Z",
    },
  ],
  totalElements: 1,
  size: 15,
  number: 0,
};

const mockNeedDetail = {
  id: needId,
  buyerUserId: "u1111111-1111-1111-1111-111111111111",
  buyerDisplayName: "Nguyễn Văn A",
  needType: "SERVICE",
  categoryId: "c1",
  categoryName: "Điện lạnh",
  title: "Cần tìm thợ sửa điều hòa Daikin",
  queryText: "sua dieu hoa",
  description: "Điều hòa phòng khách bị chảy nước gấp trong hôm nay",
  requestedQuantity: 1,
  locationAreaId: "l1",
  locationAreaName: "Vinhomes Grand Park, Tòa S1.01",
  searchRadiusMeters: 500,
  requestStatus: "ACTIVE",
  moderationStatus: "APPROVED",
  expiresAt: "2026-10-25T10:00:00Z",
  fulfilledOrderId: null,
  closedAt: null,
  createdAt: "2026-10-20T10:00:00Z",
  updatedAt: "2026-10-20T10:00:00Z",
  responses: [
    {
      id: "r1111111-1111-1111-1111-111111111111",
      merchantLocationId: "m1",
      merchantLocationName: "Điện Lạnh Sài Gòn",
      responseStatus: "ACTIVE",
      note: "Bên em nhận kiểm tra và xử lý trong 30 phút",
      createdByUserId: "u2",
      createdAt: "2026-10-20T10:30:00Z",
      updatedAt: "2026-10-20T10:30:00Z",
    },
  ],
};

describe("AdminNeedsScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockImplementation((method: string, path: string) => {
      if (method === "GET" && path.includes(`/api/v1/admin/need-requests/${needId}`)) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockNeedDetail),
        });
      }
      if (method === "GET" && path.startsWith("/api/v1/admin/need-requests")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockNeedsPage),
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    });
  });

  it("renders need requests list", async () => {
    render(<AdminNeedsScreen />);

    expect(screen.getByText("Cần mua & Nhu cầu cư dân")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Cần tìm thợ sửa điều hòa Daikin")).toBeInTheDocument();
      expect(screen.getByText("Nguyễn Văn A")).toBeInTheDocument();
    });
  });

  it("opens detail drawer on click", async () => {
    render(<AdminNeedsScreen />);

    await waitFor(() => {
      expect(screen.getByText("Cần tìm thợ sửa điều hòa Daikin")).toBeInTheDocument();
    });

    const detailBtn = screen.getByRole("button", { name: "Chi tiết" });
    fireEvent.click(detailBtn);

    await waitFor(() => {
      expect(screen.getByText("Hồ sơ nhu cầu cư dân")).toBeInTheDocument();
      expect(screen.getByText(/Danh sách cửa hàng gửi phản hồi/)).toBeInTheDocument();
    });
  });
});
