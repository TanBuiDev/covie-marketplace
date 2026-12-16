import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertDialog } from "@/components/ui/alert-dialog";

describe("AlertDialog component", () => {
  it("does not render when open is false", () => {
    render(
      <AlertDialog
        open={false}
        title="Thông báo thử nghiệm"
        description="Nội dung mô tả"
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("renders title, description and confirm button when open is true", () => {
    const handleClose = vi.fn();
    render(
      <AlertDialog
        open={true}
        title="Mã ưu đãi không khả dụng"
        description="Mã ưu đãi không tồn tại hoặc đã ngừng áp dụng."
        confirmLabel="Đồng ý"
        onClose={handleClose}
      />
    );

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText("Mã ưu đãi không khả dụng")).toBeInTheDocument();
    expect(
      screen.getByText("Mã ưu đãi không tồn tại hoặc đã ngừng áp dụng.")
    ).toBeInTheDocument();

    const confirmBtn = screen.getByRole("button", { name: "Đồng ý" });
    fireEvent.click(confirmBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when clicking the close X button", () => {
    const handleClose = vi.fn();
    render(
      <AlertDialog
        open={true}
        title="Lỗi thanh toán"
        onClose={handleClose}
      />
    );

    const closeBtn = screen.getByRole("button", { name: "Đóng thông báo" });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when pressing Escape key", () => {
    const handleClose = vi.fn();
    render(
      <AlertDialog
        open={true}
        title="Cảnh báo hệ thống"
        onClose={handleClose}
      />
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("renders different variants (warning, info, success)", () => {
    const { rerender } = render(
      <AlertDialog
        open={true}
        variant="warning"
        title="Cảnh báo số dư"
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText("Cảnh báo số dư")).toBeInTheDocument();

    rerender(
      <AlertDialog
        open={true}
        variant="success"
        title="Thành công"
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText("Thành công")).toBeInTheDocument();
  });

  it("supports confirmation mode with cancel button and onConfirm handler", () => {
    const handleClose = vi.fn();
    const handleConfirm = vi.fn();
    render(
      <AlertDialog
        open={true}
        variant="warning"
        title="Xác nhận dừng gia hạn"
        description="Bạn có chắc chắn muốn dừng gia hạn?"
        cancelLabel="Hủy bỏ"
        confirmLabel="Xác nhận dừng"
        onClose={handleClose}
        onConfirm={handleConfirm}
      />
    );

    const cancelBtn = screen.getByRole("button", { name: "Hủy bỏ" });
    const confirmBtn = screen.getByRole("button", { name: "Xác nhận dừng" });

    expect(cancelBtn).toBeInTheDocument();
    expect(confirmBtn).toBeInTheDocument();

    fireEvent.click(confirmBtn);
    expect(handleConfirm).toHaveBeenCalledTimes(1);
    expect(handleClose).not.toHaveBeenCalled();

    fireEvent.click(cancelBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});

