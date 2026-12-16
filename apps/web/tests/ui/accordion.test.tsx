import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Accordion, Collapsible, type AccordionItem } from "@/components/ui/accordion";

afterEach(cleanup);

describe("UI Primitive: Accordion component", () => {
  const sampleItems: AccordionItem[] = [
    {
      id: "policy",
      title: "Chính sách vận chuyển",
      content: <p>Giao hàng trong vòng 2 giờ</p>,
    },
    {
      id: "payment",
      title: "Phương thức thanh toán",
      content: <p>Hỗ trợ COD và VietQR</p>,
      defaultOpen: true,
    },
    {
      id: "locked",
      title: "Điều khoản nâng cao",
      content: <p>Nội dung khóa</p>,
      disabled: true,
    },
  ];

  it("renders with defaultOpen item visible and other items closed", () => {
    render(<Accordion items={sampleItems} />);

    expect(screen.getByText("Chính sách vận chuyển")).toBeInTheDocument();
    expect(screen.getByText("Hỗ trợ COD và VietQR")).toBeInTheDocument();
    expect(screen.queryByText("Giao hàng trong vòng 2 giờ")).not.toBeInTheDocument();

    const paymentBtn = screen.getByRole("button", { name: /Phương thức thanh toán/ });
    expect(paymentBtn).toHaveAttribute("aria-expanded", "true");

    const policyBtn = screen.getByRole("button", { name: /Chính sách vận chuyển/ });
    expect(policyBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("expands closed item on click and closes previously open item when allowMultiple is false", () => {
    render(<Accordion items={sampleItems} allowMultiple={false} />);

    const policyBtn = screen.getByRole("button", { name: /Chính sách vận chuyển/ });
    fireEvent.click(policyBtn);

    expect(screen.getByText("Giao hàng trong vòng 2 giờ")).toBeInTheDocument();
    expect(screen.queryByText("Hỗ trợ COD và VietQR")).not.toBeInTheDocument();
  });

  it("allows multiple items open when allowMultiple is true", () => {
    render(<Accordion items={sampleItems} allowMultiple={true} />);

    const policyBtn = screen.getByRole("button", { name: /Chính sách vận chuyển/ });
    fireEvent.click(policyBtn);

    expect(screen.getByText("Giao hàng trong vòng 2 giờ")).toBeInTheDocument();
    expect(screen.getByText("Hỗ trợ COD và VietQR")).toBeInTheDocument();
  });

  it("does not toggle disabled accordion item", () => {
    render(<Accordion items={sampleItems} />);

    const disabledBtn = screen.getByRole("button", { name: /Điều khoản nâng cao/ });
    expect(disabledBtn).toBeDisabled();

    fireEvent.click(disabledBtn);
    expect(screen.queryByText("Nội dung khóa")).not.toBeInTheDocument();
  });

  it("renders standalone Collapsible component correctly", () => {
    render(
      <Collapsible title="Thông tin kỹ thuật">
        <p>Phiên bản API v2.4</p>
      </Collapsible>
    );

    const trigger = screen.getByRole("button", { name: /Thông tin kỹ thuật/ });
    expect(screen.queryByText("Phiên bản API v2.4")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByText("Phiên bản API v2.4")).toBeInTheDocument();
  });
});
