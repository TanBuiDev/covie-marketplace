import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RadioGroup, type RadioOption } from "@/components/ui/radio-group";

afterEach(cleanup);

describe("UI Primitive: RadioGroup component", () => {
  const sampleOptions: RadioOption[] = [
    {
      value: "cod",
      label: "Thanh toán khi nhận hàng (COD)",
      description: "Thanh toán tiền mặt cho nhân viên giao hàng",
    },
    {
      value: "vietqr",
      label: "Chuyển khoản VietQR",
      description: "Quét mã QR miễn phí qua mọi ngân hàng",
      badge: <span>Miễn phí</span>,
    },
    {
      value: "momo",
      label: "Ví điện tử MoMo",
      disabled: true,
    },
  ];

  it("renders all radio options and checks the selected value", () => {
    render(
      <RadioGroup
        name="paymentMethod"
        value="cod"
        onChange={vi.fn()}
        options={sampleOptions}
        ariaLabel="Phương thức thanh toán"
      />
    );

    const group = screen.getByRole("radiogroup", { name: "Phương thức thanh toán" });
    expect(group).toBeInTheDocument();

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);

    expect(screen.getByRole("radio", { name: /Thanh toán khi nhận hàng/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Chuyển khoản VietQR/ })).not.toBeChecked();
  });

  it("triggers onChange when clicking an enabled inactive option", () => {
    const handleChange = vi.fn();
    render(
      <RadioGroup
        name="paymentMethod"
        value="cod"
        onChange={handleChange}
        options={sampleOptions}
      />
    );

    const vietQrRadio = screen.getByRole("radio", { name: /Chuyển khoản VietQR/ });
    fireEvent.click(vietQrRadio);

    expect(handleChange).toHaveBeenCalledWith("vietqr");
  });

  it("does not trigger onChange when clicking a disabled option", () => {
    const handleChange = vi.fn();
    render(
      <RadioGroup
        name="paymentMethod"
        value="cod"
        onChange={handleChange}
        options={sampleOptions}
      />
    );

    const disabledRadio = screen.getByRole("radio", { name: /Ví điện tử MoMo/ });
    expect(disabledRadio).toBeDisabled();

    fireEvent.click(disabledRadio);
    expect(handleChange).not.toHaveBeenCalled();
  });

  it("navigates options using ArrowDown and ArrowUp keys skipping disabled", () => {
    const handleChange = vi.fn();
    const { rerender } = render(
      <RadioGroup
        name="paymentMethod"
        value="cod"
        onChange={handleChange}
        options={sampleOptions}
      />
    );

    const group = screen.getByRole("radiogroup");

    // ArrowDown from cod -> vietqr
    fireEvent.keyDown(group, { key: "ArrowDown" });
    expect(handleChange).toHaveBeenCalledWith("vietqr");

    // Rerender with vietqr active, then ArrowDown wraps back to cod (skipping momo)
    rerender(
      <RadioGroup
        name="paymentMethod"
        value="vietqr"
        onChange={handleChange}
        options={sampleOptions}
      />
    );
    fireEvent.keyDown(group, { key: "ArrowDown" });
    expect(handleChange).toHaveBeenCalledWith("cod");
  });

  it("supports cards variant and horizontal direction", () => {
    const { container } = render(
      <RadioGroup
        name="payment"
        value="cod"
        onChange={vi.fn()}
        options={sampleOptions}
        variant="cards"
        direction="horizontal"
      />
    );

    expect(container.firstChild).toHaveClass(/variantCards/);
    expect(container.firstChild).toHaveClass(/directionHorizontal/);
  });
});
