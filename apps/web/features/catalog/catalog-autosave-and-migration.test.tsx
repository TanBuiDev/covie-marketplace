import { cleanup, fireEvent, render, screen, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogEditForm } from "./catalog-edit-form";
import type { components } from "@covie/api-client";

const api = vi.hoisted(() => ({
  getCategoryDetail: vi.fn(),
  updateCatalogItem: vi.fn(),
  runCatalogLifecycleAction: vi.fn(),
}));

const router = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

vi.mock("./catalog-api", () => ({
  getCategoryDetail: api.getCategoryDetail,
  updateCatalogItem: api.updateCatalogItem,
  runCatalogLifecycleAction: api.runCatalogLifecycleAction,
  updateCatalogLocationOffer: vi.fn(),
  updateCatalogVariant: vi.fn(),
  createCatalogVariant: vi.fn(),
  deleteCatalogVariant: vi.fn(),
  lookupBarcode: vi.fn(),
  fetchSocialComments: vi.fn(),
}));

const mockItem: components["schemas"]["CatalogItemManagementDetailResponse"] = {
  id: "item-123",
  name: "Bánh bông lan trứng muối",
  description: "Bánh bông lan tươi nướng mỗi ngày",
  categoryId: "cat-bakery",
  type: "PRODUCT",
  listingStatus: "ACTIVE",
  moderationStatus: "APPROVED",
  version: 1,
  allowedActions: ["UPDATE"],
  tags: ["bánh", "ăn vặt"],
  attributes: [
    {
      categoryAttributeId: "attr-expiry",
      attributeKey: "expiry_days",
      valueNumber: 3,
    },
  ],
  media: [],
};

const mockCategories: components["schemas"]["CategorySummary"][] = [
  { id: "cat-bakery", name: "Bánh ngọt & Tráng miệng", slug: "banh-ngot", catalogType: "PRODUCT" },
  { id: "cat-beverage", name: "Đồ uống & Trà sữa", slug: "do-uong", catalogType: "PRODUCT" },
];

const mockOldDetail: components["schemas"]["CategoryDetail"] = {
  id: "cat-bakery",
  name: "Bánh ngọt & Tráng miệng",
  slug: "banh-ngot",
  catalogType: "PRODUCT",
  attributes: [
    {
      id: "attr-expiry",
      name: "Hạn sử dụng (ngày)",
      attributeKey: "expiry_days",
      dataType: "NUMBER",
      required: true,
      filterable: false,
    },
  ],
};

const mockNewDetail: components["schemas"]["CategoryDetail"] = {
  id: "cat-beverage",
  name: "Đồ uống & Trà sữa",
  slug: "do-uong",
  catalogType: "PRODUCT",
  attributes: [
    {
      id: "attr-volume",
      name: "Dung tích (ml)",
      attributeKey: "volume_ml",
      dataType: "NUMBER",
      required: true,
      filterable: true,
    },
  ],
};

describe("Catalog Auto-save and Category Migration Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getCategoryDetail.mockImplementation((id: string) => {
      if (id === "cat-beverage") return Promise.resolve(mockNewDetail);
      return Promise.resolve(mockOldDetail);
    });
    api.updateCatalogItem.mockResolvedValue('"v2"');
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("1. Automatically saves changes after 1.5s debounce and updates ETag sequential queue", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    render(
      <CatalogEditForm
        merchantId="merchant-1"
        item={mockItem}
        etag={'"v1"'}
        categories={mockCategories}
      />
    );

    // Initial state: auto-save indicator should show active
    expect(screen.getByText("Tự động lưu bật")).toBeInTheDocument();

    const nameInput = screen.getByRole("textbox", { name: /Tên/i });
    fireEvent.change(nameInput, { target: { value: "Bánh bông lan phô mai chảy" } });

    // Should indicate dirty state
    expect(screen.getByText("Đang chỉnh sửa...")).toBeInTheDocument();
    expect(api.updateCatalogItem).not.toHaveBeenCalled();

    // Fast-forward 1500ms
    await act(async () => {
      vi.advanceTimersByTime(1500);
    });

    // Auto-save should have been triggered with the new name and initial etag
    await waitFor(() => {
      expect(api.updateCatalogItem).toHaveBeenCalledWith(
        "merchant-1",
        "item-123",
        '"v1"',
        expect.objectContaining({ name: "Bánh bông lan phô mai chảy" })
      );
    });

    // Indicator should update to saved state
    await waitFor(() => {
      expect(screen.getByText(/Đã lưu/i)).toBeInTheDocument();
    });
  });

  it("2. Triggers save immediately on Ctrl+S keyboard shortcut", async () => {
    render(
      <CatalogEditForm
        merchantId="merchant-1"
        item={mockItem}
        etag={'"v1"'}
        categories={mockCategories}
      />
    );

    const nameInput = screen.getByRole("textbox", { name: /Tên/i });
    fireEvent.change(nameInput, { target: { value: "Bánh mì hoa cúc" } });

    // Press Ctrl+S
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });

    await waitFor(() => {
      expect(api.updateCatalogItem).toHaveBeenCalledWith(
        "merchant-1",
        "item-123",
        '"v1"',
        expect.objectContaining({ name: "Bánh mì hoa cúc" })
      );
    });
  });

  it("3. Opens Category Migration Modal, diffs attributes, and migrates to new category", async () => {
    render(
      <CatalogEditForm
        merchantId="merchant-1"
        item={mockItem}
        etag={'"v1"'}
        categories={mockCategories}
      />
    );

    // Find and click 'Đổi danh mục' button
    const migrateBtn = screen.getByRole("button", { name: /Đổi danh mục/i });
    fireEvent.click(migrateBtn);

    // Verify modal is displayed
    expect(screen.getByText("Chuyển đổi Ngành hàng & Danh mục")).toBeInTheDocument();
    expect(screen.getByText("Danh mục hiện tại")).toBeInTheDocument();

    // Select the new category 'Đồ uống & Trà sữa'
    const newCategoryOption = screen.getByText("Đồ uống & Trà sữa");
    fireEvent.click(newCategoryOption);

    // Verify attribute diff is calculated and shown
    await waitFor(() => {
      expect(screen.getByText(/Thuộc tính mới cần bổ sung/i)).toBeInTheDocument();
      expect(screen.getByText(/Dung tích \(ml\)/i)).toBeInTheDocument();
    });

    // Confirm migration
    const confirmBtn = screen.getByRole("button", { name: "Xác nhận đổi danh mục" });
    fireEvent.click(confirmBtn);

    // Modal should close and the category name in form should reflect the new category
    await waitFor(() => {
      expect(screen.queryByText("Chuyển đổi Ngành hàng & Danh mục")).not.toBeInTheDocument();
    });

    // Fill in the new required attribute 'Dung tích (ml)'
    const volumeInput = await screen.findByRole("spinbutton");
    fireEvent.change(volumeInput, { target: { value: "500" } });

    // Save to verify primaryCategoryId and new attributes are included in the patch
    fireEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));

    await waitFor(() => {
      expect(api.updateCatalogItem).toHaveBeenCalledWith(
        "merchant-1",
        "item-123",
        expect.any(String),
        expect.objectContaining({
          primaryCategoryId: "cat-beverage",
          attributes: expect.arrayContaining([
            expect.objectContaining({ attributeKey: "volume_ml", valueNumber: 500 }),
          ]),
        })
      );
    });
  });
});
