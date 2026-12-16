import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadMoreButton } from "@/components/ui/load-more-button";

afterEach(cleanup);

describe("UI Primitive: LoadMoreButton component", () => {
  it("renders load more button and handles click", () => {
    const handleLoadMore = vi.fn();
    render(<LoadMoreButton hasMore={true} loading={false} onLoadMore={handleLoadMore} />);

    const btn = screen.getByRole("button", { name: /Tải thêm/ });
    expect(btn).toBeInTheDocument();
    expect(btn).not.toBeDisabled();

    fireEvent.click(btn);
    expect(handleLoadMore).toHaveBeenCalledTimes(1);
  });

  it("renders loading spinner and disabled state when loading is true", () => {
    render(<LoadMoreButton hasMore={true} loading={true} onLoadMore={vi.fn()} />);

    const btn = screen.getByTestId("load-more-button");
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Đang tải thêm...")).toBeInTheDocument();
  });

  it("renders ended message when hasMore is false", () => {
    render(<LoadMoreButton hasMore={false} loading={false} onLoadMore={vi.fn()} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Đã tải hết tất cả dữ liệu")).toBeInTheDocument();
  });

  it("renders error state with retry button", () => {
    const handleRetry = vi.fn();
    render(
      <LoadMoreButton
        hasMore={true}
        loading={false}
        onLoadMore={vi.fn()}
        error="Mất kết nối mạng"
        onRetry={handleRetry}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Mất kết nối mạng");
    const retryBtn = screen.getByRole("button", { name: "Thử lại" });
    fireEvent.click(retryBtn);

    expect(handleRetry).toHaveBeenCalledTimes(1);
  });
});
