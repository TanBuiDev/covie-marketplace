import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Tabs, type TabItem } from "@/components/ui/tabs";

afterEach(cleanup);

describe("UI Primitive: Tabs component", () => {
  const sampleItems: TabItem[] = [
    { key: "all", label: "Tất cả", count: 24 },
    { key: "products", label: "Sản phẩm", count: 18 },
    { key: "services", label: "Dịch vụ", count: 6 },
    { key: "disabled-tab", label: "Đã khóa", disabled: true },
  ];

  it("renders all tab items with correct roles and attributes", () => {
    render(<Tabs items={sampleItems} value="all" onChange={vi.fn()} ariaLabel="Bộ lọc món" />);

    const tablist = screen.getByRole("tablist", { name: "Bộ lọc món" });
    expect(tablist).toBeInTheDocument();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(4);

    expect(screen.getByRole("tab", { name: /Tất cả/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Sản phẩm/ })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("24")).toBeInTheDocument();
  });

  it("calls onChange when clicking an enabled inactive tab", () => {
    const handleChange = vi.fn();
    render(<Tabs items={sampleItems} value="all" onChange={handleChange} />);

    const productsTab = screen.getByRole("tab", { name: /Sản phẩm/ });
    fireEvent.click(productsTab);

    expect(handleChange).toHaveBeenCalledWith("products");
  });

  it("does not call onChange when clicking a disabled tab", () => {
    const handleChange = vi.fn();
    render(<Tabs items={sampleItems} value="all" onChange={handleChange} />);

    const disabledTab = screen.getByRole("tab", { name: /Đã khóa/ });
    expect(disabledTab).toBeDisabled();

    fireEvent.click(disabledTab);
    expect(handleChange).not.toHaveBeenCalled();
  });

  it("navigates with ArrowRight and ArrowLeft keys among enabled tabs", () => {
    const handleChange = vi.fn();
    const { rerender } = render(
      <Tabs items={sampleItems} value="all" onChange={handleChange} />
    );

    const tablist = screen.getByRole("tablist");

    // Press ArrowRight from 'all' -> should target 'products'
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(handleChange).toHaveBeenCalledWith("products");

    // Rerender with 'products' active
    rerender(<Tabs items={sampleItems} value="products" onChange={handleChange} />);
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(handleChange).toHaveBeenCalledWith("services");

    // From 'services', next enabled tab skips 'disabled-tab' and wraps to 'all'
    rerender(<Tabs items={sampleItems} value="services" onChange={handleChange} />);
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(handleChange).toHaveBeenCalledWith("all");

    // ArrowLeft from 'all' wraps backward to 'services' (skipping disabled)
    rerender(<Tabs items={sampleItems} value="all" onChange={handleChange} />);
    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(handleChange).toHaveBeenCalledWith("services");
  });

  it("navigates to first and last tabs using Home and End keys", () => {
    const handleChange = vi.fn();
    render(<Tabs items={sampleItems} value="services" onChange={handleChange} />);

    const tablist = screen.getByRole("tablist");

    fireEvent.keyDown(tablist, { key: "Home" });
    expect(handleChange).toHaveBeenCalledWith("all");

    fireEvent.keyDown(tablist, { key: "End" });
    expect(handleChange).toHaveBeenCalledWith("services"); // last non-disabled tab
  });

  it("supports underline and pills variants", () => {
    const { container, rerender } = render(
      <Tabs items={sampleItems} value="all" onChange={vi.fn()} variant="underline" />
    );
    expect(container.firstChild).toHaveClass(/variantUnderline/);

    rerender(<Tabs items={sampleItems} value="all" onChange={vi.fn()} variant="pills" />);
    expect(container.firstChild).toHaveClass(/variantPills/);
  });

  it("supports fullWidth prop", () => {
    const { container } = render(
      <Tabs items={sampleItems} value="all" onChange={vi.fn()} fullWidth />
    );
    expect(container.firstChild).toHaveClass(/fullWidth/);
  });
});
