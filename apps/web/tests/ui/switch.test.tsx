import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Switch } from "@/components/ui/switch";

afterEach(cleanup);

describe("UI Primitive: Switch component", () => {
  it("renders with role='switch' and correct aria-checked attribute", () => {
    render(<Switch checked={false} onChange={vi.fn()} label="Bật giao hàng nhanh" />);

    const switchBtn = screen.getByRole("switch", { name: "Bật giao hàng nhanh" });
    expect(switchBtn).toBeInTheDocument();
    expect(switchBtn).toHaveAttribute("aria-checked", "false");
  });

  it("calls onChange when clicked on switch button", () => {
    const handleChange = vi.fn();
    render(<Switch checked={false} onChange={handleChange} label="Tự động in đơn" />);

    const switchBtn = screen.getByRole("switch", { name: "Tự động in đơn" });
    fireEvent.click(switchBtn);

    expect(handleChange).toHaveBeenCalledWith(true);
  });

  it("calls onChange when clicked on the label text", () => {
    const handleChange = vi.fn();
    render(<Switch checked={true} onChange={handleChange} label="Nhận thông báo qua chuông" />);

    const labelText = screen.getByText("Nhận thông báo qua chuông");
    fireEvent.click(labelText);

    expect(handleChange).toHaveBeenCalledWith(false);
  });

  it("toggles on Space and Enter key presses", () => {
    const handleChange = vi.fn();
    render(<Switch checked={false} onChange={handleChange} label="Phím tắt" />);

    const switchBtn = screen.getByRole("switch", { name: "Phím tắt" });

    fireEvent.keyDown(switchBtn, { key: " " });
    expect(handleChange).toHaveBeenCalledWith(true);

    fireEvent.keyDown(switchBtn, { key: "Enter" });
    expect(handleChange).toHaveBeenCalledWith(true);
  });

  it("does not toggle when disabled", () => {
    const handleChange = vi.fn();
    render(<Switch disabled checked={false} onChange={handleChange} label="Chức năng bị khóa" />);

    const switchBtn = screen.getByRole("switch", { name: "Chức năng bị khóa" });
    expect(switchBtn).toBeDisabled();

    fireEvent.click(switchBtn);
    expect(handleChange).not.toHaveBeenCalled();

    fireEvent.keyDown(switchBtn, { key: " " });
    expect(handleChange).not.toHaveBeenCalled();
  });

  it("supports sm and md size classes", () => {
    const { container, rerender } = render(
      <Switch size="sm" checked={false} onChange={vi.fn()} label="Size nhỏ" />
    );
    expect(container.firstChild).toHaveClass(/switchSm/);

    rerender(<Switch size="md" checked={false} onChange={vi.fn()} label="Size vừa" />);
    expect(container.firstChild).toHaveClass(/switchMd/);
  });
});
