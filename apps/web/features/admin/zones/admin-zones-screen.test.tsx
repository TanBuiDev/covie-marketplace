import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminZonesScreen } from "./admin-zones-screen";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/api-client", () => ({ requestBrowserApi: mocks.request }));

const rootZoneId = "11111111-1111-1111-1111-111111111111";
const childZoneId = "22222222-2222-2222-2222-222222222222";

const mockAreas = [
  {
    id: rootZoneId,
    name: "Vinhomes Grand Park",
    slug: "vinhomes-grand-park",
    areaType: "COMMUNITY",
    parentId: null,
    parentName: null,
    sortOrder: 0,
    status: "ACTIVE",
    createdAt: "2026-10-20T00:00:00Z",
    updatedAt: "2026-10-20T00:00:00Z",
  },
  {
    id: childZoneId,
    name: "Phân khu Rainbow",
    slug: "rainbow",
    areaType: "ZONE",
    parentId: rootZoneId,
    parentName: "Vinhomes Grand Park",
    sortOrder: 1,
    status: "ACTIVE",
    createdAt: "2026-10-20T00:00:00Z",
    updatedAt: "2026-10-20T00:00:00Z",
  },
];

describe("AdminZonesScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockImplementation((method: string, path: string) => {
      if (method === "GET" && path.startsWith("/api/v1/admin/location-areas")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockAreas),
        });
      }
      if (method === "PATCH" && path.includes("/status")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ...mockAreas[0], status: "INACTIVE" }),
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    });
  });

  it("renders page header and location areas list", async () => {
    render(<AdminZonesScreen />);

    expect(screen.getByText("Khu vực & Phân vùng địa bàn")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Vinhomes Grand Park")).toBeInTheDocument();
      expect(screen.getByText("Phân khu Rainbow")).toBeInTheDocument();
    });

    expect(screen.getByText("vinhomes-grand-park")).toBeInTheDocument();
    expect(screen.getByText("rainbow")).toBeInTheDocument();
  });

  it("opens create modal when clicking Thêm khu vực mới", async () => {
    render(<AdminZonesScreen />);

    await waitFor(() => {
      expect(screen.getByText("Vinhomes Grand Park")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Thêm khu vực mới"));

    await waitFor(() => {
      expect(screen.getByText("Phân cấp địa bàn phục vụ phân vùng cư dân & điều hướng")).toBeInTheDocument();
    });
  });

  it("handles status toggle when clicking Tạm ngưng", async () => {
    render(<AdminZonesScreen />);

    await waitFor(() => {
      expect(screen.getByText("Vinhomes Grand Park")).toBeInTheDocument();
    });

    const toggleButtons = screen.getAllByTitle("Tạm ngưng hoạt động");
    expect(toggleButtons.length).toBeGreaterThan(0);
    fireEvent.click(toggleButtons[0]!);

    await waitFor(() => {
      expect(mocks.request).toHaveBeenCalledWith(
        "PATCH",
        `/api/v1/admin/location-areas/${rootZoneId}/status`,
        expect.objectContaining({
          body: JSON.stringify({ status: "INACTIVE" }),
        })
      );
    });
  });
});
