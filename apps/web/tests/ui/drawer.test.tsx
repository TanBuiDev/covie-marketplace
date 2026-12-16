import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader } from "@/components/ui/drawer";

afterEach(cleanup);

describe("UI Primitive: Drawer component", () => {
  it("does not render when isOpen is false", () => {
    render(
      <Drawer isOpen={false} onClose={vi.fn()} title="Bảng điều khiển">
        <p>Nội dung ẩn</p>
      </Drawer>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders with title, subtitle, content, footer and handles close button click", () => {
    const handleClose = vi.fn();
    render(
      <Drawer
        isOpen={true}
        onClose={handleClose}
        title="Bộ lọc nâng cao"
        subtitle="Chọn danh mục và khoảng giá"
        footer={<button type="button">Áp dụng</button>}
      >
        <p>Danh sách bộ lọc</p>
      </Drawer>
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Bộ lọc nâng cao")).toBeInTheDocument();
    expect(screen.getByText("Chọn danh mục và khoảng giá")).toBeInTheDocument();
    expect(screen.getByText("Danh sách bộ lọc")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Áp dụng" })).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: "Đóng bảng trượt" });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("closes when clicking on backdrop", () => {
    const handleClose = vi.fn();
    render(
      <Drawer isOpen={true} onClose={handleClose} closeOnBackdropClick={true}>
        <div>Nội dung</div>
      </Drawer>
    );

    const backdrop = screen.getByTestId("drawer-backdrop");
    fireEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape key press", () => {
    const handleClose = vi.fn();
    render(
      <Drawer isOpen={true} onClose={handleClose}>
        <div>Nội dung</div>
      </Drawer>
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("supports bottom sheet placement and renders drag handle", () => {
    const { container } = render(
      <Drawer isOpen={true} onClose={vi.fn()} placement="bottom">
        <div>Nội dung mobile sheet</div>
      </Drawer>
    );

    const dialog = screen.getByTestId("drawer-dialog");
    expect(dialog.className).toContain("placementBottom");
    expect(container.parentElement?.querySelector("[aria-hidden='true']")).toBeInTheDocument();
  });

  it("supports left placement and custom width", () => {
    render(
      <Drawer isOpen={true} onClose={vi.fn()} placement="left" width={380}>
        <div>Nội dung panel trái</div>
      </Drawer>
    );

    const dialog = screen.getByTestId("drawer-dialog");
    expect(dialog.className).toContain("placementLeft");
    expect(dialog.style.width).toBe("380px");
  });

  it("renders subcomponents DrawerHeader, DrawerBody, DrawerFooter", () => {
    render(
      <div>
        <DrawerHeader>Header tùy chỉnh</DrawerHeader>
        <DrawerBody>Body tùy chỉnh</DrawerBody>
        <DrawerFooter>Footer tùy chỉnh</DrawerFooter>
      </div>
    );

    expect(screen.getByText("Header tùy chỉnh")).toBeInTheDocument();
    expect(screen.getByText("Body tùy chỉnh")).toBeInTheDocument();
    expect(screen.getByText("Footer tùy chỉnh")).toBeInTheDocument();
  });
});
