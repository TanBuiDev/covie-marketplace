import { createRef } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Input, SearchInput } from "../../components/ui/input";

describe("Input Component", () => {
  it("renders with placeholder and handles text input", () => {
    const handleChange = vi.fn();
    render(
      <Input
        placeholder="Nhập tên..."
        onChange={handleChange}
        data-testid="test-input"
      />
    );

    const input = screen.getByPlaceholderText("Nhập tên...");
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Nguyễn Văn A" } });
    expect(handleChange).toHaveBeenCalled();
    expect(input).toHaveValue("Nguyễn Văn A");
  });

  it("renders label and associates with input using id", () => {
    render(<Input label="Họ và tên" id="fullname-input" required />);

    const label = screen.getByText("Họ và tên");
    expect(label).toBeInTheDocument();
    expect(screen.getByText("*")).toBeInTheDocument();

    const input = screen.getByLabelText(/Họ và tên/);
    expect(input).toHaveAttribute("id", "fullname-input");
    expect(input).toBeRequired();
  });

  it("renders error message with alert role and aria-invalid", () => {
    render(
      <Input
        label="Email"
        error="Email không đúng định dạng"
        data-testid="email-input"
      />
    );

    const errorAlert = screen.getByRole("alert");
    expect(errorAlert).toHaveTextContent("Email không đúng định dạng");

    const input = screen.getByRole("textbox", { name: /Email/ });
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("renders hint text when no error", () => {
    render(
      <Input
        label="Mã định danh"
        hint="Nhập chuỗi 8 ký tự số"
      />
    );

    expect(screen.getByText("Nhập chuỗi 8 ký tự số")).toBeInTheDocument();
  });

  it("supports iconLeft and iconRight", () => {
    render(
      <Input
        iconLeft={<span data-testid="left-icon">🔍</span>}
        iconRight={<span data-testid="right-icon">✓</span>}
        placeholder="Tìm kiếm"
      />
    );

    expect(screen.getByTestId("left-icon")).toBeInTheDocument();
    expect(screen.getByTestId("right-icon")).toBeInTheDocument();
  });

  it("supports clearable button to reset input", () => {
    const handleClear = vi.fn();
    render(
      <Input
        defaultValue="Từ khóa cũ"
        clearable
        onClear={handleClear}
      />
    );

    const clearBtn = screen.getByRole("button", { name: "Xóa nội dung nhập" });
    expect(clearBtn).toBeInTheDocument();

    fireEvent.click(clearBtn);
    expect(handleClear).toHaveBeenCalled();

    const input = screen.getByRole("textbox");
    expect(input).toHaveValue("");
  });

  it("forwards ref to the native input element", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Input ref={ref} placeholder="Test ref" />);

    expect(ref.current).toBeInstanceOf(HTMLInputElement);
    expect(ref.current?.placeholder).toBe("Test ref");
  });

  it("renders disabled state properly", () => {
    render(<Input placeholder="Không thể chỉnh sửa" disabled />);

    const input = screen.getByPlaceholderText("Không thể chỉnh sửa");
    expect(input).toBeDisabled();
  });
});

describe("SearchInput Component", () => {
  it("renders with search icon and triggers onSearch on Enter key", () => {
    const handleSearch = vi.fn();
    render(
      <SearchInput
        placeholder="Tìm sản phẩm..."
        onSearch={handleSearch}
        defaultValue="Áo thun"
      />
    );

    const input = screen.getByPlaceholderText("Tìm sản phẩm...");
    expect(input).toHaveAttribute("type", "search");
    expect(input).toHaveValue("Áo thun");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(handleSearch).toHaveBeenCalledWith("Áo thun");
  });
});
