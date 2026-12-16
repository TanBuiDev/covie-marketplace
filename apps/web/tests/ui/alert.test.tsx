import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Alert } from "@/components/ui/alert";

afterEach(cleanup);

describe("UI Primitive: Alert component", () => {
  it("renders title, description and info icon with role='status'", () => {
    render(
      <Alert title="Bản cập nhật mới">
        Hệ thống vừa cập nhật tính năng định vị khu vực.
      </Alert>
    );

    const alert = screen.getByRole("status");
    expect(alert).toBeInTheDocument();
    expect(screen.getByText("Bản cập nhật mới")).toBeInTheDocument();
    expect(screen.getByText("Hệ thống vừa cập nhật tính năng định vị khu vực.")).toBeInTheDocument();
  });

  it("uses role='alert' for error and warning tones", () => {
    const { rerender } = render(
      <Alert tone="error" title="Lỗi thanh toán">
        Số dư tài khoản không đủ
      </Alert>
    );
    expect(screen.getByRole("alert")).toHaveAttribute("aria-live", "assertive");

    rerender(
      <Alert tone="warning" title="Cảnh báo phiên đăng nhập">
        Phiên của bạn sắp hết hạn
      </Alert>
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("supports success tone and bordered variant", () => {
    render(
      <Alert tone="success" variant="bordered" title="Hoàn tất">
        Đơn hàng đã được xác nhận
      </Alert>
    );

    const alert = screen.getByRole("status");
    expect(alert.className).toContain("borderedSuccess");
  });

  it("renders action button and handles interaction", () => {
    const handleAction = vi.fn();
    render(
      <Alert
        title="Gói cước sắp hết hạn"
        action={<button type="button" onClick={handleAction}>Gia hạn ngay</button>}
      >
        Vui lòng gia hạn trước ngày 30/10.
      </Alert>
    );

    const actionBtn = screen.getByRole("button", { name: "Gia hạn ngay" });
    fireEvent.click(actionBtn);
    expect(handleAction).toHaveBeenCalledTimes(1);
  });

  it("closes and hides alert when clicking close button", () => {
    const handleClose = vi.fn();
    render(
      <Alert closable onClose={handleClose} title="Thông báo có thể đóng">
        Nội dung thông báo
      </Alert>
    );

    const closeBtn = screen.getByRole("button", { name: "Đóng cảnh báo" });
    fireEvent.click(closeBtn);

    expect(handleClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
