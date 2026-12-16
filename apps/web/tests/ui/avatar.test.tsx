import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Avatar, getInitials } from "@/components/ui/avatar";

afterEach(cleanup);

describe("UI Primitive: Avatar component", () => {
  it("computes initials correctly", () => {
    expect(getInitials("Nguyễn Văn An")).toBe("NA");
    expect(getInitials("Tiệm Bún Bò Huế")).toBe("TH");
    expect(getInitials("Cơm")).toBe("CƠ");
    expect(getInitials("")).toBe("");
  });

  it("renders image when src is provided", () => {
    render(<Avatar src="https://example.com/avatar.jpg" alt="Ảnh người dùng" />);
    const img = screen.getByRole("img", { name: "Ảnh người dùng" });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "https://example.com/avatar.jpg");
  });

  it("renders initials fallback when src is missing but name is provided", () => {
    render(<Avatar name="Trần Thị Bình" />);
    expect(screen.getByText("TB")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("falls back to initials when image trigger onError", () => {
    render(<Avatar src="https://broken-link.com/404.jpg" name="Lê Hùng" />);
    const img = screen.getByRole("img");
    fireEvent.error(img);

    expect(screen.getByText("LH")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("renders default fallback user icon when both src and name are absent", () => {
    const { container } = render(<Avatar />);
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("supports rounded squircle shape and different sizes", () => {
    const { rerender } = render(<Avatar name="Shop CoVie" shape="rounded" size="lg" />);
    const container = screen.getByTestId("avatar-container");
    expect(container.className).toContain("shapeRounded");
    expect(container.className).toContain("sizeLg");

    rerender(<Avatar name="Shop CoVie" shape="circle" size="xs" />);
    expect(container.className).toContain("shapeCircle");
    expect(container.className).toContain("sizeXs");
  });

  it("renders status badge when status is specified", () => {
    render(<Avatar name="Bác Sĩ" status="online" />);
    expect(screen.getByTestId("avatar-status-online")).toBeInTheDocument();
  });
});
