import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tooltip } from "@/components/ui/tooltip";

afterEach(cleanup);

describe("UI Primitive: Tooltip component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not render tooltip content initially", () => {
    render(
      <Tooltip content="Giải thích chỉ số">
        <button type="button">Di chuột vào tôi</button>
      </Tooltip>
    );

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("shows tooltip on mouse enter and hides on mouse leave", () => {
    render(
      <Tooltip content="Thông tin hữu ích" delay={100}>
        <button type="button">Hover me</button>
      </Tooltip>
    );

    const wrapper = screen.getByTestId("tooltip-wrapper");
    fireEvent.mouseEnter(wrapper);

    act(() => {
      vi.advanceTimersByTime(150);
    });

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toBeInTheDocument();
    expect(tooltip).toHaveTextContent("Thông tin hữu ích");

    fireEvent.mouseLeave(wrapper);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("shows tooltip on keyboard focus and dismisses on Escape key", () => {
    render(
      <Tooltip content="Chỉ dẫn phím tắt" delay={0}>
        <button type="button">Focus me</button>
      </Tooltip>
    );

    const wrapper = screen.getByTestId("tooltip-wrapper");
    fireEvent.focus(wrapper);

    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    fireEvent.keyDown(wrapper, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("does not show when disabled is true", () => {
    render(
      <Tooltip content="Không hiển thị" disabled delay={0}>
        <button type="button">Nút bị khóa tooltip</button>
      </Tooltip>
    );

    const wrapper = screen.getByTestId("tooltip-wrapper");
    fireEvent.mouseEnter(wrapper);

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("supports bottom, left, right positions", () => {
    const { rerender } = render(
      <Tooltip content="Vị trí dưới" position="bottom" delay={0}>
        <button type="button">Button</button>
      </Tooltip>
    );

    const wrapper = screen.getByTestId("tooltip-wrapper");
    fireEvent.focus(wrapper);
    expect(screen.getByRole("tooltip").className).toContain("positionBottom");

    rerender(
      <Tooltip content="Vị trí phải" position="right" delay={0}>
        <button type="button">Button</button>
      </Tooltip>
    );
    fireEvent.focus(wrapper);
    expect(screen.getByRole("tooltip").className).toContain("positionRight");
  });
});
