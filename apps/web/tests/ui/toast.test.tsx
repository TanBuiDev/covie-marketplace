import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toast } from "@/components/ui/toast";
import { ToastProvider, useToast } from "@/components/ui/toast-provider";

afterEach(cleanup);

describe("UI Primitive: Toast component & ToastProvider", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders a standalone Toast with message, title, and proper aria roles", () => {
    const handleDismiss = vi.fn();
    render(
      <Toast
        id="t-1"
        type="success"
        title="Thành công"
        message="Lưu sản phẩm thành công"
        onDismiss={handleDismiss}
      />
    );

    expect(screen.getByTestId("toast-success")).toBeInTheDocument();
    expect(screen.getByText("Thành công")).toBeInTheDocument();
    expect(screen.getByText("Lưu sản phẩm thành công")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");

    const closeBtn = screen.getByRole("button", { name: "Đóng thông báo" });
    fireEvent.click(closeBtn);
    expect(handleDismiss).toHaveBeenCalledWith("t-1");
  });

  it("renders error toast with role='alert' and aria-live='assertive'", () => {
    render(
      <Toast
        id="t-err"
        type="error"
        title="Lỗi xử lý"
        message="Không thể kết nối máy chủ"
        onDismiss={vi.fn()}
      />
    );

    const alertToast = screen.getByRole("alert");
    expect(alertToast).toBeInTheDocument();
    expect(alertToast).toHaveAttribute("aria-live", "assertive");
  });

  it("displays toasts via useToast() and ToastProvider, then auto dismisses", () => {
    function TestConsumer() {
      const toast = useToast();
      return (
        <div>
          <button
            type="button"
            onClick={() => toast.success("Đã thêm vào giỏ hàng", { title: "Giỏ hàng" })}
          >
            Thêm món
          </button>
          <button
            type="button"
            onClick={() => toast.error("Số lượng không hợp lệ")}
          >
            Báo lỗi
          </button>
        </div>
      );
    }

    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>
    );

    // Initial state: no toasts
    expect(screen.queryByTestId("toast-container")).not.toBeInTheDocument();

    // Trigger success toast
    fireEvent.click(screen.getByRole("button", { name: "Thêm món" }));
    expect(screen.getByTestId("toast-container")).toBeInTheDocument();
    expect(screen.getByText("Đã thêm vào giỏ hàng")).toBeInTheDocument();

    // Trigger error toast (stacking)
    fireEvent.click(screen.getByRole("button", { name: "Báo lỗi" }));
    expect(screen.getByText("Số lượng không hợp lệ")).toBeInTheDocument();

    // Fast-forward timer past default 3500ms
    act(() => {
      vi.advanceTimersByTime(4000);
    });

    // Toasts should auto dismiss
    expect(screen.queryByText("Đã thêm vào giỏ hàng")).not.toBeInTheDocument();
    expect(screen.queryByText("Số lượng không hợp lệ")).not.toBeInTheDocument();
  });

  it("allows manually closing toast via close button within provider", () => {
    function TestConsumer() {
      const toast = useToast();
      return (
        <button
          type="button"
          onClick={() => toast.info("Thông tin cập nhật mới")}
        >
          Hiện tin
        </button>
      );
    }

    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Hiện tin" }));
    expect(screen.getByText("Thông tin cập nhật mới")).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: "Đóng thông báo" });
    fireEvent.click(closeBtn);

    expect(screen.queryByText("Thông tin cập nhật mới")).not.toBeInTheDocument();
  });
});
