import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatCard } from "@/components/ui/stat-card";

afterEach(cleanup);

describe("UI Primitive: StatCard component", () => {
  it("renders title and metric value", () => {
    render(<StatCard title="Tổng đơn hàng" value="1,248" />);
    expect(screen.getByText("Tổng đơn hàng")).toBeInTheDocument();
    expect(screen.getByText("1,248")).toBeInTheDocument();
  });

  it("renders positive delta badge with correct label", () => {
    render(
      <StatCard
        title="Doanh thu"
        value="12.500.000 ₫"
        delta="+14.2%"
        deltaType="positive"
        deltaLabel="Tăng 14.2% so với tháng trước"
      />
    );

    const deltaBadge = screen.getByLabelText("Tăng 14.2% so với tháng trước");
    expect(deltaBadge).toBeInTheDocument();
    expect(deltaBadge.className).toContain("deltaPositive");
  });

  it("renders negative delta badge with correct class", () => {
    render(
      <StatCard
        title="Tỷ lệ hủy đơn"
        value="2.1%"
        delta="-0.8%"
        deltaType="negative"
      />
    );

    expect(screen.getByText("-0.8%").parentElement?.className).toContain("deltaNegative");
  });

  it("renders subtext note when provided", () => {
    render(
      <StatCard
        title="Khách hàng mới"
        value="48"
        subtext="Tính từ 00:00 hôm nay"
      />
    );

    expect(screen.getByText("Tính từ 00:00 hôm nay")).toBeInTheDocument();
  });

  it("renders skeleton placeholder when loading is true", () => {
    render(<StatCard title="Đang tải..." value="0" loading />);
    expect(screen.getByTestId("stat-card-loading")).toBeInTheDocument();
  });

  it("triggers onClick callback and supports keyboard Enter", () => {
    const handleClick = vi.fn();
    render(<StatCard title="Xem chi tiết" value="Xem" onClick={handleClick} />);

    const card = screen.getByRole("button");
    fireEvent.click(card);
    expect(handleClick).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(card, { key: "Enter" });
    expect(handleClick).toHaveBeenCalledTimes(2);
  });
});
