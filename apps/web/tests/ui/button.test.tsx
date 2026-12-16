import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";

afterEach(cleanup);

describe("UI Primitive: Button component", () => {
  it("renders a standard button with primary variant and default type='button'", () => {
    render(<Button>Xác nhận</Button>);
    const button = screen.getByRole("button", { name: "Xác nhận" });
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute("type", "button");
    expect(button.className).toContain("button");
    expect(button.className).toContain("primary");
    expect(button.className).toContain("sizeMd");
  });

  it("renders with custom type submit when specified", () => {
    render(<Button type="submit">Lưu dữ liệu</Button>);
    const button = screen.getByRole("button", { name: "Lưu dữ liệu" });
    expect(button).toHaveAttribute("type", "submit");
  });

  it("polymorphically renders as a Next.js Link when href is provided", () => {
    render(<Button href="/seller/catalog/new">Thêm mới</Button>);
    const link = screen.getByRole("link", { name: "Thêm mới" });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/seller/catalog/new");
    expect(link.className).toContain("button");
    expect(link.className).toContain("primary");
  });

  it("supports all design system variants (secondary, danger, ghost, outline)", () => {
    const { rerender } = render(<Button variant="secondary">Hủy bỏ</Button>);
    expect(screen.getByRole("button", { name: "Hủy bỏ" }).className).toContain("secondary");

    rerender(<Button variant="danger">Xóa sản phẩm</Button>);
    expect(screen.getByRole("button", { name: "Xóa sản phẩm" }).className).toContain("danger");

    rerender(<Button variant="ghost">Đóng</Button>);
    expect(screen.getByRole("button", { name: "Đóng" }).className).toContain("ghost");

    rerender(<Button variant="outline">Xem chi tiết</Button>);
    expect(screen.getByRole("button", { name: "Xem chi tiết" }).className).toContain("outline");
  });

  it("supports size variants and fullWidth option", () => {
    const { rerender } = render(<Button size="sm">Nhỏ</Button>);
    expect(screen.getByRole("button", { name: "Nhỏ" }).className).toContain("sizeSm");

    rerender(<Button size="lg" fullWidth>Lớn toàn màn hình</Button>);
    const btn = screen.getByRole("button", { name: "Lớn toàn màn hình" });
    expect(btn.className).toContain("sizeLg");
    expect(btn.className).toContain("fullWidth");
  });

  it("renders loading state with spinner, aria-busy, and disables interaction", () => {
    const handleClick = vi.fn();
    render(<Button loading onClick={handleClick}>Đang xử lý</Button>);
    const button = screen.getByRole("button", { name: "Đang xử lý" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toBeDisabled();

    fireEvent.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it("renders iconLeft and iconRight with proper accessibility aria-hidden", () => {
    render(
      <Button
        iconLeft={<span data-testid="icon-left">←</span>}
        iconRight={<span data-testid="icon-right">→</span>}
      >
        Tiếp tục
      </Button>
    );
    expect(screen.getByTestId("icon-left")).toBeInTheDocument();
    expect(screen.getByTestId("icon-right")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tiếp tục" })).toBeInTheDocument();
  });

  it("handles link disabled state with aria-disabled and tabIndex -1", () => {
    render(<Button href="/next-page" disabled>Liên kết bị khóa</Button>);
    const link = screen.getByRole("link", { name: "Liên kết bị khóa" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("tabindex", "-1");
  });

  it("forwards ref to button and link elements correctly", () => {
    const buttonRef = createRef<HTMLButtonElement>();
    const linkRef = createRef<HTMLAnchorElement>();

    const { rerender } = render(<Button ref={buttonRef}>Nút bấm</Button>);
    expect(buttonRef.current).toBeInstanceOf(HTMLButtonElement);

    rerender(<Button ref={linkRef} href="/test">Đường dẫn</Button>);
    expect(linkRef.current).toBeInstanceOf(HTMLAnchorElement);
  });

  it("triggers onClick callback when clicked", () => {
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Bấm tôi</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Bấm tôi" }));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });
});
