import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Skeleton } from "@/components/ui/skeleton";

afterEach(cleanup);

describe("UI Primitive: Skeleton component", () => {
  it("renders with role='status' and aria-busy='true'", () => {
    render(<Skeleton />);
    const skeleton = screen.getByRole("status");
    expect(skeleton).toBeInTheDocument();
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(skeleton).toHaveAttribute("aria-label", "Đang tải dữ liệu...");
    expect(skeleton.className).toContain("variantText");
    expect(skeleton.className).toContain("animated");
  });

  it("supports circular, rounded, and rectangular variants", () => {
    const { rerender } = render(<Skeleton variant="circular" />);
    expect(screen.getByRole("status").className).toContain("variantCircular");

    rerender(<Skeleton variant="rounded" />);
    expect(screen.getByRole("status").className).toContain("variantRounded");

    rerender(<Skeleton variant="rectangular" />);
    expect(screen.getByRole("status").className).toContain("variantRectangular");
  });

  it("applies custom width and height via props", () => {
    render(<Skeleton width={200} height={50} />);
    const skeleton = screen.getByRole("status");
    expect(skeleton.style.width).toBe("200px");
    expect(skeleton.style.height).toBe("50px");
  });

  it("renders group of skeletons when count > 1", () => {
    render(<Skeleton count={4} />);
    const group = screen.getByTestId("skeleton-group");
    expect(group).toBeInTheDocument();
    expect(group.children).toHaveLength(4);
  });

  it("disables animation when animated is false", () => {
    render(<Skeleton animated={false} />);
    expect(screen.getByRole("status").className).not.toContain("animated");
  });
});
