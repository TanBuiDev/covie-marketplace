import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminCategoryManagementScreen } from "./admin-category-management-screen";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/api-client", () => ({ requestBrowserApi: mocks.request }));

const rootCategoryId = "c0000000-0000-0000-0000-000000000001";
const childCategoryId = "c0000000-0000-0000-0000-000000000012";
const attrId = "a0000000-0000-0000-0000-000000000101";

const mockCategories = [
  {
    id: rootCategoryId,
    parentId: null,
    name: "Ẩm thực & Món ngon",
    slug: "am-thuc-mon-ngon",
    catalogType: "PRODUCT",
    status: "ACTIVE",
    sortOrder: 1,
    attributeCount: 0,
  },
  {
    id: childCategoryId,
    parentId: rootCategoryId,
    name: "Món nấu chín & Ăn liền",
    slug: "mon-nau-chin-an-lien",
    catalogType: "PRODUCT",
    status: "ACTIVE",
    sortOrder: 1,
    attributeCount: 2,
  },
];

const mockDetail = {
  id: childCategoryId,
  parentId: rootCategoryId,
  name: "Món nấu chín & Ăn liền",
  slug: "mon-nau-chin-an-lien",
  catalogType: "PRODUCT",
  status: "ACTIVE",
  sortOrder: 1,
  attributes: [
    {
      id: attrId,
      name: "Hạn sử dụng",
      attributeKey: "expiry_info",
      dataType: "TEXT",
      required: true,
      filterable: false,
      sortOrder: 1,
      options: [],
    },
    {
      id: "a0000000-0000-0000-0000-000000000102",
      name: "Cách bảo quản",
      attributeKey: "preservation_method",
      dataType: "SINGLE_SELECT",
      required: true,
      filterable: true,
      sortOrder: 2,
      options: [
        { id: "opt-1", value: "Nhiệt độ phòng", sortOrder: 1 },
        { id: "opt-2", value: "Ngăn mát tủ lạnh", sortOrder: 2 },
      ],
    },
  ],
  children: [],
};

const jsonRes = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("Admin Category Management Screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockImplementation((method: string, path: string) => {
      if (path === "/api/v1/admin/categories") {
        return Promise.resolve(jsonRes(mockCategories));
      }
      if (path.includes(childCategoryId)) {
        return Promise.resolve(jsonRes(mockDetail));
      }
      if (path.includes(rootCategoryId)) {
        return Promise.resolve(
          jsonRes({
            ...mockCategories[0],
            attributes: [],
            children: [mockCategories[1]],
          })
        );
      }
      return Promise.resolve(jsonRes({}));
    });
  });

  it("renders category hierarchy tree and loads detail upon selection", async () => {
    render(<AdminCategoryManagementScreen />);

    // Verify tree items loaded
    const rootMatches = await screen.findAllByText("Ẩm thực & Món ngon");
    expect(rootMatches.length).toBeGreaterThan(0);
    const childMatches = await screen.findAllByText("Món nấu chín & Ăn liền");
    expect(childMatches.length).toBeGreaterThan(0);

    // Click on child category
    fireEvent.click(childMatches[0]!);

    // Verify attributes are displayed
    await waitFor(() => {
      expect(screen.getByText("Hạn sử dụng")).toBeInTheDocument();
      expect(screen.getByText("Cách bảo quản")).toBeInTheDocument();
      expect(screen.getByText("expiry_info")).toBeInTheDocument();
      expect(screen.getByText("preservation_method")).toBeInTheDocument();
      expect(screen.getByText("Nhiệt độ phòng")).toBeInTheDocument();
    });
  });

  it("opens attribute modal and submits new attribute", async () => {
    mocks.request.mockImplementation((method: string, path: string, body?: unknown) => {
      if (method === "POST" && path.includes("/attributes")) {
        return Promise.resolve(
          jsonRes({
            id: "a-new-id",
            name: "Món chay",
            attributeKey: "is_vegetarian",
            dataType: "BOOLEAN",
            required: false,
            filterable: true,
            sortOrder: 3,
            options: [],
          }, 201)
        );
      }
      if (path.includes(childCategoryId)) {
        return Promise.resolve(jsonRes(mockDetail));
      }
      return Promise.resolve(jsonRes(mockCategories));
    });

    render(<AdminCategoryManagementScreen />);
    const childMatches1 = await screen.findAllByText("Món nấu chín & Ăn liền");
    fireEvent.click(childMatches1[0]!);

    const addAttrBtn = await screen.findByRole("button", { name: /Thêm thuộc tính/i });
    fireEvent.click(addAttrBtn);

    // Verify modal open
    expect(screen.getByText("Thêm thuộc tính ngành hàng")).toBeInTheDocument();

    // Fill form
    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: Hạn sử dụng/i), {
      target: { value: "Món chay" },
    });

    // Submit
    const submitBtn = screen.getByRole("button", { name: "Tạo thuộc tính" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mocks.request).toHaveBeenCalledWith(
        "POST",
        expect.stringContaining("/attributes"),
        expect.objectContaining({ name: "Món chay" })
      );
    });
  });

  it("deletes attribute upon confirmation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mocks.request.mockImplementation((method: string, path: string) => {
      if (method === "DELETE" && path.includes("/attributes/")) {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (path.includes(childCategoryId)) {
        return Promise.resolve(jsonRes(mockDetail));
      }
      return Promise.resolve(jsonRes(mockCategories));
    });

    render(<AdminCategoryManagementScreen />);
    const childMatches2 = await screen.findAllByText("Món nấu chín & Ăn liền");
    fireEvent.click(childMatches2[0]!);

    const deleteButtons = await screen.findAllByTitle("Xóa thuộc tính");
    expect(deleteButtons.length).toBeGreaterThan(0);
    fireEvent.click(deleteButtons[0]!);

    const dialog = await screen.findByRole("alertdialog");
    const confirmBtn = within(dialog).getByRole("button", { name: "Xóa thuộc tính" });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mocks.request).toHaveBeenCalledWith(
        "DELETE",
        expect.stringContaining(`/attributes/${attrId}`),
        undefined
      );
    });
  });
});
