import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "@/components/ui/checkbox";

afterEach(cleanup);

describe("UI Primitive: Checkbox component", () => {
  it("renders with label and unchecked by default", () => {
    render(<Checkbox label="Ghi nhớ đăng nhập" />);
    const checkbox = screen.getByRole("checkbox", { name: "Ghi nhớ đăng nhập" });
    expect(checkbox).toBeInTheDocument();
    expect(checkbox).not.toBeChecked();
  });

  it("handles uncontrolled defaultChecked state", () => {
    render(<Checkbox defaultChecked label="Đồng ý điều khoản" />);
    const checkbox = screen.getByRole("checkbox", { name: "Đồng ý điều khoản" });
    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
  });

  it("handles controlled state and calls onChange callback", () => {
    const handleChange = vi.fn();
    const { rerender } = render(
      <Checkbox checked={false} onChange={handleChange} label="Nhận thông báo" />
    );

    const checkbox = screen.getByRole("checkbox", { name: "Nhận thông báo" });
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    expect(handleChange).toHaveBeenCalledWith(true);

    rerender(<Checkbox checked={true} onChange={handleChange} label="Nhận thông báo" />);
    expect(checkbox).toBeChecked();
  });

  it("renders description and error message", () => {
    render(
      <Checkbox
        label="Xác thực OTP"
        description="Mã sẽ được gửi về SMS"
        error="Vui lòng tích chọn trước khi tiếp tục"
      />
    );

    expect(screen.getByText("Mã sẽ được gửi về SMS")).toBeInTheDocument();
    expect(screen.getByText("Vui lòng tích chọn trước khi tiếp tục")).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
  });

  it("does not trigger onChange when disabled", () => {
    const handleChange = vi.fn();
    render(<Checkbox disabled onChange={handleChange} label="Tùy chọn bị khóa" />);

    const checkbox = screen.getByRole("checkbox", { name: "Tùy chọn bị khóa" });
    expect(checkbox).toBeDisabled();

    fireEvent.click(checkbox);
    expect(handleChange).not.toHaveBeenCalled();
  });

  it("forwards ref to the underlying input element", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Checkbox ref={ref} label="Tham chiếu ref" />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });
});
