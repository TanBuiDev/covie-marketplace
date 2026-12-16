import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PageHeader } from "@/components/ui/page-header";

afterEach(cleanup);

describe("UI Primitive: PageHeader component", () => {
  it("renders h1 heading title and description", () => {
    render(
      <PageHeader
        title="Quản lý Sản phẩm"
        description="Danh sách các món ăn đang được niêm yết trên CoVie"
      />
    );

    const heading = screen.getByRole("heading", { level: 1, name: "Quản lý Sản phẩm" });
    expect(heading).toBeInTheDocument();
    expect(screen.getByText("Danh sách các món ăn đang được niêm yết trên CoVie")).toBeInTheDocument();
  });

  it("renders eyebrow, badge, and icon", () => {
    render(
      <PageHeader
        title="Báo cáo Doanh thu"
        eyebrow="Tài chính"
        badge={<span data-testid="status-badge">Trực tiếp</span>}
        icon={<span data-testid="header-icon">📊</span>}
      />
    );

    expect(screen.getByText("Tài chính")).toBeInTheDocument();
    expect(screen.getByTestId("status-badge")).toBeInTheDocument();
    expect(screen.getByTestId("header-icon")).toBeInTheDocument();
  });

  it("renders action buttons and breadcrumbs", () => {
    render(
      <PageHeader
        title="Đơn hàng"
        breadcrumbs={<span>Trang chủ / Đơn hàng</span>}
        actions={<button type="button">Tạo đơn</button>}
      />
    );

    expect(screen.getByText("Trang chủ / Đơn hàng")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tạo đơn" })).toBeInTheDocument();
  });

  it("renders back button", () => {
    render(
      <PageHeader
        title="Chi tiết đơn #1042"
        backButton={<button type="button" aria-label="Quay lại">←</button>}
      />
    );

    expect(screen.getByRole("button", { name: "Quay lại" })).toBeInTheDocument();
  });
});
