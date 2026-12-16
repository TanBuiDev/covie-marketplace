import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Badge } from "@/components/ui/badge";

afterEach(cleanup);

describe("UI Primitive: Badge component", () => {
  it("renders children with default neutral subtle style", () => {
    render(<Badge>Mặc định</Badge>);
    const badge = screen.getByText("Mặc định").parentElement;
    expect(badge).toBeInTheDocument();
    expect(badge?.className).toContain("badge");
    expect(badge?.className).toContain("subtleNeutral");
    expect(badge?.className).toContain("sizeSm");
  });

  it("supports all tone colors (primary, success, warning, danger, info, purple)", () => {
    const { rerender } = render(<Badge tone="primary">Chính sách</Badge>);
    expect(screen.getByText("Chính sách").parentElement?.className).toContain("subtlePrimary");

    rerender(<Badge tone="success">Hoàn thành</Badge>);
    expect(screen.getByText("Hoàn thành").parentElement?.className).toContain("subtleSuccess");

    rerender(<Badge tone="warning">Chờ xử lý</Badge>);
    expect(screen.getByText("Chờ xử lý").parentElement?.className).toContain("subtleWarning");

    rerender(<Badge tone="danger">Đã hủy</Badge>);
    expect(screen.getByText("Đã hủy").parentElement?.className).toContain("subtleDanger");

    rerender(<Badge tone="info">Thông tin</Badge>);
    expect(screen.getByText("Thông tin").parentElement?.className).toContain("subtleInfo");

    rerender(<Badge tone="purple">VIP</Badge>);
    expect(screen.getByText("VIP").parentElement?.className).toContain("subtlePurple");
  });

  it("supports solid and outline variants", () => {
    const { rerender } = render(
      <Badge variant="solid" tone="primary">
        Nổi bật
      </Badge>
    );
    expect(screen.getByText("Nổi bật").parentElement?.className).toContain("solidPrimary");

    rerender(
      <Badge variant="outline" tone="primary">
        Viền nét
      </Badge>
    );
    expect(screen.getByText("Viền nét").parentElement?.className).toContain("outlinePrimary");
  });

  it("supports xs and md sizes", () => {
    const { rerender } = render(<Badge size="xs">Cực nhỏ</Badge>);
    expect(screen.getByText("Cực nhỏ").parentElement?.className).toContain("sizeXs");

    rerender(<Badge size="md">Vừa</Badge>);
    expect(screen.getByText("Vừa").parentElement?.className).toContain("sizeMd");
  });

  it("renders status dot when dot={true}", () => {
    const { container } = render(<Badge dot tone="success">Đang hoạt động</Badge>);
    const dot = container.querySelector("[aria-hidden='true']");
    expect(dot).toBeInTheDocument();
    expect(dot?.className).toContain("dot");
  });

  it("renders custom icon when provided", () => {
    render(
      <Badge icon={<span data-testid="badge-icon">★</span>}>
        Đánh giá cao
      </Badge>
    );
    expect(screen.getByTestId("badge-icon")).toBeInTheDocument();
  });

  it("renders remove button and triggers onRemove when clicked", () => {
    const handleRemove = vi.fn();
    render(
      <Badge removable onRemove={handleRemove}>
        Thẻ có thể xóa
      </Badge>
    );

    const removeBtn = screen.getByRole("button", { name: "Gỡ bỏ" });
    expect(removeBtn).toBeInTheDocument();

    fireEvent.click(removeBtn);
    expect(handleRemove).toHaveBeenCalledTimes(1);
  });
});
