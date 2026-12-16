import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuantityStepper } from "@/components/ui/quantity-stepper";

afterEach(cleanup);

describe("UI Primitive: QuantityStepper component", () => {
  it("renders current quantity with polite aria-live output", () => {
    render(<QuantityStepper quantity={3} onChange={vi.fn()} />);

    const output = screen.getByRole("status");
    expect(output).toHaveTextContent("3");
    expect(output).toHaveAttribute("aria-label", "Số lượng");
  });

  it("calls onChange with quantity + 1 when clicking plus button", () => {
    const handleChange = vi.fn();
    render(<QuantityStepper quantity={2} onChange={handleChange} />);

    const plusBtn = screen.getByRole("button", { name: "Tăng số lượng" });
    fireEvent.click(plusBtn);

    expect(handleChange).toHaveBeenCalledWith(3);
  });

  it("calls onChange with quantity - 1 when clicking minus button", () => {
    const handleChange = vi.fn();
    render(<QuantityStepper quantity={5} onChange={handleChange} />);

    const minusBtn = screen.getByRole("button", { name: "Giảm số lượng" });
    fireEvent.click(minusBtn);

    expect(handleChange).toHaveBeenCalledWith(4);
  });

  it("disables decrement button when quantity is 1", () => {
    const handleChange = vi.fn();
    render(<QuantityStepper quantity={1} onChange={handleChange} />);

    const minusBtn = screen.getByRole("button", { name: "Giảm số lượng" });
    expect(minusBtn).toBeDisabled();

    fireEvent.click(minusBtn);
    expect(handleChange).not.toHaveBeenCalled();
  });

  it("disables both buttons when disabled prop is true", () => {
    const handleChange = vi.fn();
    render(<QuantityStepper quantity={4} disabled={true} onChange={handleChange} />);

    const minusBtn = screen.getByRole("button", { name: "Giảm số lượng" });
    const plusBtn = screen.getByRole("button", { name: "Tăng số lượng" });

    expect(minusBtn).toBeDisabled();
    expect(plusBtn).toBeDisabled();

    fireEvent.click(plusBtn);
    expect(handleChange).not.toHaveBeenCalled();
  });
});
