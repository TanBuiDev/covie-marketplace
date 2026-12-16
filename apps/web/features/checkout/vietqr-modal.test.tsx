import { cleanup, fireEvent, render, screen, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VietQRModal } from "./vietqr-modal";

describe("VietQRModal Component Tests", () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    orderId: "order-99887766-5544",
    orderCode: "889911",
    amount: 150000,
    bankName: "MB Bank (Quân Đội)",
    accountNo: "0988889999",
    accountName: "COVIE VIETNAM COMMERCE",
    onPaymentSuccess: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("1. Renders QR code, formatted amount, bank info and copyable transfer content", () => {
    render(<VietQRModal {...defaultProps} />);

    expect(screen.getByText("Thanh toán VietQR Tức thì")).toBeInTheDocument();
    expect(screen.getByText("150.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("MB Bank (Quân Đội)")).toBeInTheDocument();
    expect(screen.getByText("0988889999")).toBeInTheDocument();
    expect(screen.getByText("COVIE VIETNAM COMMERCE")).toBeInTheDocument();
    expect(screen.getByText("COVIE 889911")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "VietQR Payment Code" })).toBeInTheDocument();
  });

  it("2. Formats countdown timer starting at 15:00 and decrements over time", () => {
    vi.useFakeTimers();
    render(<VietQRModal {...defaultProps} />);

    expect(screen.getByText(/Hết hạn sau: 15:00/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(65000); // 1m 5s
    });

    expect(screen.getByText(/Hết hạn sau: 13:55/i)).toBeInTheDocument();
  });

  it("3. Copies account number and transfer note to clipboard with visual confirmation", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    render(<VietQRModal {...defaultProps} />);

    const copyAccBtn = screen.getByTitle("Sao chép số tài khoản");
    fireEvent.click(copyAccBtn);
    expect(writeTextMock).toHaveBeenCalledWith("0988889999");

    const copyMsgBtn = screen.getByTitle("Sao chép nội dung chuyển khoản");
    fireEvent.click(copyMsgBtn);
    expect(writeTextMock).toHaveBeenCalledWith("COVIE 889911");
  });

  it("4. Simulates verification when clicking 'Tôi đã chuyển khoản' and calls onPaymentSuccess", async () => {
    vi.useFakeTimers();
    render(<VietQRModal {...defaultProps} />);

    const verifyBtn = screen.getByRole("button", { name: "Tôi đã chuyển khoản" });
    fireEvent.click(verifyBtn);

    // Shows verifying state
    expect(screen.getByText("Đang đối soát...")).toBeInTheDocument();

    // Advance verification timeout (1500ms)
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(screen.getByText("Đã xác nhận thanh toán!")).toBeInTheDocument();

    // Advance callback timeout (1200ms)
    act(() => {
      vi.advanceTimersByTime(1200);
    });

    expect(defaultProps.onPaymentSuccess).toHaveBeenCalledOnce();
  });

  it("5. Triggers onClose when clicking cancel or close button", () => {
    render(<VietQRModal {...defaultProps} />);

    const closeBtn = screen.getByLabelText("Đóng popup");
    fireEvent.click(closeBtn);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);

    const cancelBtn = screen.getByRole("button", { name: "Để sau (COD)" });
    fireEvent.click(cancelBtn);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(2);
  });
});
