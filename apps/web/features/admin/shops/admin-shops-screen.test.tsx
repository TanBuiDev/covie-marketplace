import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminShopsScreen } from "./admin-shops-screen";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/api-client", () => ({ requestBrowserApi: mocks.request }));

const shopId = "44444444-4444-4444-4444-444444444444";

const mockShopsPage = {
  content: [
    {
      id: shopId,
      merchantProfileId: "m1111111-1111-1111-1111-111111111111",
      merchantName: "Tiệm Bánh Mì Cô Ba",
      name: "Chi nhánh S1.02 Vinhomes",
      addressText: "S1.02 Shophouse, Vinhomes Grand Park",
      locationAreaId: "l1",
      locationAreaName: "Vinhomes Grand Park, Phân khu Rainbow",
      locationStatus: "ACTIVE",
      pickupEnabled: true,
      sellerDeliveryEnabled: true,
      serviceEnabled: false,
      createdAt: "2026-10-20T08:00:00Z",
      updatedAt: "2026-10-20T08:00:00Z",
    },
  ],
  totalElements: 1,
  size: 15,
  number: 0,
};

const mockShopDetail = {
  id: shopId,
  merchantProfileId: "m1111111-1111-1111-1111-111111111111",
  merchantName: "Tiệm Bánh Mì Cô Ba",
  name: "Chi nhánh S1.02 Vinhomes",
  addressText: "S1.02 Shophouse, Vinhomes Grand Park",
  locationAreaId: "l1",
  locationAreaName: "Vinhomes Grand Park, Phân khu Rainbow",
  locationStatus: "ACTIVE",
  pinSource: "GPS_VERIFIED",
  timezone: "Asia/Ho_Chi_Minh",
  pickupEnabled: true,
  sellerDeliveryEnabled: true,
  serviceEnabled: false,
  minimumDeliveryOrder: 50000,
  currencyCode: "VND",
  createdAt: "2026-10-20T08:00:00Z",
  updatedAt: "2026-10-20T08:00:00Z",
};

describe("AdminShopsScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockImplementation((method: string, path: string) => {
      if (method === "GET" && path.includes(`/api/v1/admin/shops/${shopId}`)) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockShopDetail),
        });
      }
      if (method === "GET" && path.startsWith("/api/v1/admin/shops")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockShopsPage),
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    });
  });

  it("renders shops list", async () => {
    render(<AdminShopsScreen />);

    expect(screen.getByText("Cửa hàng & Điểm bán")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Chi nhánh S1.02 Vinhomes")).toBeInTheDocument();
      expect(screen.getByText("Tiệm Bánh Mì Cô Ba")).toBeInTheDocument();
    });
  });

  it("opens detail drawer on click", async () => {
    render(<AdminShopsScreen />);

    await waitFor(() => {
      expect(screen.getByText("Chi nhánh S1.02 Vinhomes")).toBeInTheDocument();
    });

    const detailBtn = screen.getByRole("button", { name: "Chi tiết" });
    fireEvent.click(detailBtn);

    await waitFor(() => {
      expect(screen.getByText("Chi tiết Cửa hàng & Điểm bán")).toBeInTheDocument();
      expect(screen.getByText("Đơn hàng tối thiểu")).toBeInTheDocument();
    });
  });
});
