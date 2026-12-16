import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Rating } from "@/components/ui/rating";

afterEach(cleanup);

describe("UI Primitive: Rating component", () => {
  it("renders readOnly stars with role='img' and accessible aria-label", () => {
    render(<Rating value={4.8} max={5} showText count={124} />);

    const container = screen.getByRole("img", { name: "Đánh giá 4.8 trên 5 sao" });
    expect(container).toBeInTheDocument();
    expect(screen.getByText("4.8")).toBeInTheDocument();
    expect(screen.getByText("(124)")).toBeInTheDocument();
  });

  it("renders interactive star buttons when readOnly is false", () => {
    const handleChange = vi.fn();
    render(<Rating value={3} readOnly={false} onChange={handleChange} />);

    const stars = screen.getAllByRole("button");
    expect(stars).toHaveLength(5);

    fireEvent.click(screen.getByRole("button", { name: "4 sao" }));
    expect(handleChange).toHaveBeenCalledWith(4);
  });

  it("updates preview on star hover in interactive mode", () => {
    const handleChange = vi.fn();
    render(<Rating value={2} readOnly={false} onChange={handleChange} />);

    const fourthStar = screen.getByTestId("rating-star-4");
    fireEvent.mouseEnter(fourthStar);

    expect(fourthStar.className).toContain("starFilled");

    fireEvent.mouseLeave(fourthStar.parentElement!);
  });

  it("supports size classes", () => {
    const { container, rerender } = render(<Rating value={5} size="sm" />);
    expect(container.firstChild).toHaveClass(/sizeSm/);

    rerender(<Rating value={5} size="lg" />);
    expect(container.firstChild).toHaveClass(/sizeLg/);
  });
});
