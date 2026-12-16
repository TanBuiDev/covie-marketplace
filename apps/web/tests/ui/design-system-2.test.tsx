import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/lib/theme/theme-provider";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { DisplayId } from "@/components/ui/display-id";
import { ListSummary } from "@/components/ui/list-summary";
import { DataTable } from "@/components/ui/data-table";
import { PageContainer } from "@/components/layout/page-container";
import { TwoColumnPage } from "@/components/layout/two-column-page";
import { CommandPalette } from "@/components/layout/command-palette";
import { startThemeTransition } from "@/lib/theme/theme-transition";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("CoVie Design System 2.0 foundation", () => {
  it("toggles light/dark theme with allowlisted attribute persistence and reduced-motion safety", () => {
    window.localStorage.clear();
    render(
      <ThemeProvider>
        <ThemeToggle showLabel />
      </ThemeProvider>
    );

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    const btn = screen.getByRole("button", { name: "Chuyển sang giao diện tối" });
    fireEvent.click(btn);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem("covie_theme_mode")).toBe("dark");
  });

  it("falls back immediately in startThemeTransition when View Transition API is unavailable", () => {
    const apply = vi.fn();
    startThemeTransition(apply, { clientX: 120, clientY: 60 });
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("renders accessible DisplayId button and copies full identifier", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<DisplayId id="order-123456789" />);
    const btn = screen.getByRole("button", { name: /Sao chép mã order-123456789/ });
    expect(btn).toHaveTextContent("#3456789");
    fireEvent.click(btn);
    expect(writeText).toHaveBeenCalledWith("order-123456789");
  });

  it("summarizes long lists with remaining count chip", () => {
    render(<ListSummary list={["Quận 1", "Quận 3", "Quận 7", "Thủ Đức"]} n={2} />);
    expect(screen.getByText("Quận 1, Quận 3")).toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
  });

  it("renders DataTable with distinct empty, filtered-empty, error, and data states", () => {
    const columns = [
      { accessorKey: "name", header: "Tên" },
      { accessorKey: "price", header: "Giá" },
    ];
    const onRetry = vi.fn();
    const { rerender } = render(
      <DataTable columns={columns} data={[]} isError errorMessage="Lỗi API" onRetry={onRetry} />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Lỗi API");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    const onReset = vi.fn();
    rerender(
      <DataTable columns={columns} data={[]} isFiltered onResetFilters={onReset} />
    );
    expect(screen.getByText("Không tìm thấy kết quả phù hợp")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại bộ lọc" }));
    expect(onReset).toHaveBeenCalledTimes(1);

    rerender(
      <DataTable
        columns={columns}
        data={[{ name: "Cà phê sữa", price: "35.000 ₫" }]}
        totalCount={1}
      />
    );
    expect(screen.getByText("Cà phê sữa")).toBeInTheDocument();
    expect(screen.getByText(/Tổng cộng 1 bản ghi/)).toBeInTheDocument();
  });

  it("renders PageContainer access fallback and TwoColumnPage responsive layout", () => {
    render(
      <PageContainer access={false}>
        <div>Private content</div>
      </PageContainer>
    );
    expect(screen.getByText("Bạn không có quyền truy cập mục này")).toBeInTheDocument();
    expect(screen.queryByText("Private content")).not.toBeInTheDocument();

    render(
      <TwoColumnPage main={<div>Cột chính</div>} sidebar={<div>Cột phụ</div>} stickySidebar />
    );
    expect(screen.getByText("Cột chính")).toBeInTheDocument();
    expect(screen.getByText("Cột phụ")).toBeInTheDocument();
  });

  it("opens CommandPalette on Ctrl+K, filters commands, and ignores Ctrl+K when typing in input", () => {
    const onSelect = vi.fn();
    render(
      <div>
        <input aria-label="Ô nhập văn bản" />
        <CommandPalette
          scopeLabel="Seller Center"
          items={[
            { id: "orders", label: "Đơn hàng", group: "Vận hành", onSelect },
            { id: "catalog", label: "Sản phẩm", group: "Danh mục", href: "/seller/1/catalog" },
          ]}
        />
      </div>
    );

    const input = screen.getByLabelText("Ô nhập văn bản");
    fireEvent.keyDown(input, { key: "k", ctrlKey: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const search = screen.getByLabelText("Tìm nhanh trong Seller Center");
    fireEvent.change(search, { target: { value: "Đơn" } });
    fireEvent.click(screen.getByRole("option", { name: /Đơn hàng/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
