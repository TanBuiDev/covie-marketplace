import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Price, formatPrice } from "@/components/ui/price";

afterEach(cleanup);

describe("UI Primitive: Price component", () => {
  it("formats price with Vietnamese dots and ₫ symbol", () => {
    render(<Price amount={35000} />);
    const formatted = formatPrice(35000);
    expect(screen.getByText(formatted)).toBeInTheDocument();
    expect(screen.getByText("₫")).toBeInTheDocument();
  });

  it("renders negotiable text when amount is undefined or null", () => {
    const { rerender } = render(<Price />);
    expect(screen.getByText("Thỏa thuận")).toBeInTheDocument();

    rerender(<Price amount={null} negotiableText="Liên hệ" />);
    expect(screen.getByText("Liên hệ")).toBeInTheDocument();
  });

  it("renders strike-through original price and discount badge when originalAmount is higher", () => {
    render(<Price amount={40000} originalAmount={50000} />);
    const origFormatted = formatPrice(50000);

    expect(screen.getByText(new RegExp(origFormatted))).toBeInTheDocument();
    expect(screen.getByText("-20%")).toBeInTheDocument();
  });

  it("does not render discount badge when discountBadge is false", () => {
    render(<Price amount={40000} originalAmount={50000} discountBadge={false} />);
    expect(screen.queryByText("-20%")).not.toBeInTheDocument();
  });

  it("supports size classes", () => {
    const { container, rerender } = render(<Price amount={25000} size="sm" />);
    expect(container.firstChild).toHaveClass(/sizeSm/);

    rerender(<Price amount={25000} size="xl" />);
    expect(container.firstChild).toHaveClass(/sizeXl/);
  });
});
