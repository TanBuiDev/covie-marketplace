import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { SellerBillingPanel } from "./seller-billing-panel";

const mocks = vi.hoisted(() => ({ request: vi.fn(), qr: vi.fn() }));
vi.mock("@/lib/api/api-client", () => ({ requestBrowserApi: mocks.request }));
vi.mock("qrcode", () => ({ toDataURL: mocks.qr }));

const base = "/api/v1/merchants/shop/billing";
const futureIso = (daysAhead: number) => new Date(Date.now() + daysAhead * 86_400_000).toISOString();
const pastIso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
const invoice = { invoiceId: "invoice", invoiceNumber: "CB-123", amountVnd: 15000,
  status: "PENDING_PAYMENT", periodStart: pastIso(1), periodEnd: futureIso(29) };
const payment = { invoiceId: "invoice", invoiceStatus: "PENDING_PAYMENT", amountVnd: 15000,
  checkoutUrl: "https://pay.payos.vn/web/recovered", expiresAt: futureIso(1) };
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

beforeEach(() => {
  mocks.request.mockReset();
  mocks.qr.mockReset().mockResolvedValue("data:image/png;base64,Zml4dHVyZQ==");
});

function fixture(pendingInitially: boolean, checkoutFailureStatus = 503) {
  let pending = pendingInitially;
  let paid = false;
  mocks.request.mockImplementation(async (method: string, path: string) => {
    if (path === "/api/v1/billing/plans") return response([
      { id: "plan", code: "MONTHLY", name: "Monthly", priceVnd: 15000, cycleMonths: 1, revision: 1 },
    ]);
    if (path === base + "/summary") return response({ enforced: false });
    if (path === base + "/subscription") return response({ status: "NONE" });
    if (path === base + "/invoices") return response(pending ? [{ ...invoice, status: paid ? "PAID" : invoice.status }] : []);
    if (path === base + "/invoices/invoice") return response({ ...payment, invoiceStatus: paid ? "PAID" : payment.invoiceStatus });
    if (path.includes("/quote?")) return response({ code: null, discountVnd: 0, amountDueVnd: 15000,
      quoteId: "quote", quoteExpiresAt: new Date(Date.now() + 60000).toISOString(), planRevision: 1 });
    if (method === "POST" && path === base + "/checkout") {
      pending = true;
      return response({ error: { code: "BILLING_PAYMENT_UNAVAILABLE", message: "Payment pending",
        details: { invoiceId: invoice.invoiceId, statusPath: base + "/invoices/invoice" } } }, checkoutFailureStatus);
    }
    throw new Error("Unexpected request " + method + " " + path);
  });
  return () => { paid = true; };
}

it("recovers the pending invoice link after mount without creating another payment", async () => {
  fixture(true);
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  expect(await screen.findByRole("link", { name: /Mở payOS/ })).toHaveAttribute("href", payment.checkoutUrl);
  expect(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i })).toBeDisabled();
  expect(mocks.request.mock.calls.filter(([method, path]) => method === "POST" && path.endsWith("/checkout"))).toHaveLength(0);
});

it("shows server period days without overriding the independent selling permission", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => path === base + "/subscription"
    ? Promise.resolve(response({ status: "ACTIVE", planCode: "MONTHLY", periodEnd: new Date(Date.now() + 86400000).toISOString() }))
    : path === base + "/summary" ? Promise.resolve(response({ enforced: true, canSell: false })) : successfulRead(method, path));
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  expect(await screen.findByText(/Còn khoảng 1 ngày/)).toBeInTheDocument();
  expect(screen.getByText("Chưa có thuê bao hợp lệ để mở bán.")).toBeInTheDocument();
});

it("shows a failed manual status refresh and safely retries without another checkout", async () => {
  fixture(true);
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  await screen.findByRole("link", { name: /Mở payOS/ });
  mocks.request.mockRejectedValueOnce(new Error("Không thể tải lại trạng thái"));
  fireEvent.click(screen.getByRole("button", { name: "Tải lại trạng thái thanh toán" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Không thể tải lại trạng thái");
  expect(screen.getByRole("link", { name: /Mở payOS/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tải lại trạng thái thanh toán" }));
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  expect(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i })).toBeDisabled();
  expect(mocks.request.mock.calls.filter(([method, path]) => method === "POST" && path.endsWith("/checkout"))).toHaveLength(0);
});

it("retains server-confirmed payment after a recovered invoice leaves the pending list", async () => {
  const markPaid = fixture(true);
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  await screen.findByRole("link", { name: /Mở payOS/ });
  markPaid();
  await waitFor(() => expect(screen.getByRole("cell", { name: "PAID" })).toBeInTheDocument(), { timeout: 6500 });
  expect(screen.getByRole("heading", { name: "Đã xác nhận thanh toán" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Mở payOS/ })).not.toBeInTheDocument();
  expect(mocks.request.mock.calls.every(([method]) => method === "GET")).toBe(true);
}, 10000);

it("presents the supplied current checkout QR, invoice reference and advisory expiry timers", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => method === "POST" && path === base + "/checkout"
    ? Promise.resolve(response({ ...payment, orderCode: 4000000000, qrPayload: "signed-provider-qr" }))
    : successfulRead(method, path));
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  fireEvent.click(await screen.findByRole("button", { name: /Áp dụng|Kiểm tra số tiền/i }));
  await screen.findByText(/Phải thanh toán: 15\.000đ/);
  fireEvent.click(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i }));
  expect(await screen.findByRole("img", { name: "Mã QR thanh toán payOS cho hóa đơn CB-4000000000" }))
    .toHaveAttribute("src", "data:image/png;base64,Zml4dHVyZQ==");
  const paymentHeading = screen.getByRole("heading", { name: "Đang chờ xác nhận" });
  expect(paymentHeading).toBeInTheDocument();
  expect(paymentHeading.querySelector("[role='status']")).not.toBeInTheDocument();
  expect(paymentHeading.closest("[role='status']")).toBeInTheDocument();
  expect(screen.getByRole("timer", { name: "Báo giá còn hiệu lực" })).toHaveAttribute("aria-live", "off");
  expect(mocks.qr).toHaveBeenCalledWith("signed-provider-qr", expect.objectContaining({ margin: 4 }));
  expect(screen.getByRole("button", { name: "Sao chép mã hóa đơn CB-4000000000" })).toBeInTheDocument();
  expect(screen.getByRole("timer", { name: "Link thanh toán còn hiệu lực" })).toHaveAttribute("aria-live", "off");
  expect(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i })).toBeDisabled();
  expect(screen.queryByText("Đã xác nhận thanh toán")).not.toBeInTheDocument();
});

it("performs seamless 1-click checkout without requiring manual voucher preview", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => method === "POST" && path === base + "/checkout"
    ? Promise.resolve(response({ ...payment, orderCode: 4000000000, qrPayload: "signed-provider-qr" }))
    : successfulRead(method, path));
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  const checkoutBtn = await screen.findByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i });
  expect(checkoutBtn).toBeEnabled();
  fireEvent.click(checkoutBtn);
  expect(await screen.findByRole("img", { name: "Mã QR thanh toán payOS cho hóa đơn CB-4000000000" }))
    .toHaveAttribute("src", "data:image/png;base64,Zml4dHVyZQ==");
  expect(mocks.request.mock.calls.some(([method, path]) => method === "POST" && path.includes("/quote?"))).toBe(true);
  expect(mocks.request.mock.calls.some(([method, path]) => method === "POST" && path === base + "/checkout")).toBe(true);
});

it("safely halts checkout and displays an error if an entered voucher is invalid without charging full price", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => {
    if (path.includes("/quote?") && path.includes("voucherCode=INVALID99")) {
      return Promise.resolve(response({ error: { code: "VOUCHER_NOT_FOUND", message: "Mã ưu đãi không tồn tại" } }, 404));
    }
    return successfulRead(method, path);
  });
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  const input = await screen.findByRole("textbox", { name: "Mã ưu đãi" });
  fireEvent.change(input, { target: { value: "INVALID99" } });
  fireEvent.click(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Mã ưu đãi không tồn tại");
  expect(mocks.request.mock.calls.filter(([method, path]) => method === "POST" && path.endsWith("/checkout"))).toHaveLength(0);
});

it("translates raw backend message 'Subscription promotion is unavailable.' to friendly Vietnamese", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => {
    if (path.includes("/quote?") && path.includes("voucherCode=UNKNOWNCODE")) {
      return Promise.resolve(response({ error: { code: "BILLING_PRICE_INVALID", message: "Subscription promotion is unavailable." } }, 422));
    }
    return successfulRead(method, path);
  });
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  const input = await screen.findByRole("textbox", { name: "Mã ưu đãi" });
  fireEvent.change(input, { target: { value: "UNKNOWNCODE" } });
  fireEvent.click(screen.getByRole("button", { name: /Áp dụng|Kiểm tra số tiền/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Mã ưu đãi không tồn tại hoặc đã ngừng áp dụng.");
  expect(screen.queryByText("Subscription promotion is unavailable.")).not.toBeInTheDocument();
});

it("supports applying a voucher and canceling it back to normal", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => {
    if (path.includes("/quote?") && path.includes("voucherCode=GIAM5K")) {
      return Promise.resolve(response({
        code: "GIAM5K", discountVnd: 5000, amountDueVnd: 10000,
        quoteId: "quote-discounted", quoteExpiresAt: new Date(Date.now() + 60000).toISOString(), planRevision: 1,
      }));
    }
    return successfulRead(method, path);
  });
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  const input = await screen.findByRole("textbox", { name: "Mã ưu đãi" });
  fireEvent.change(input, { target: { value: "GIAM5K" } });
  fireEvent.click(screen.getByRole("button", { name: /Áp dụng|Kiểm tra số tiền/i }));
  expect(await screen.findByText(/Giảm 5\.000đ/)).toBeInTheDocument();
  expect(screen.getByText("Phải thanh toán: 10.000đ")).toBeInTheDocument();
  const clearBtn = screen.getByRole("button", { name: "Hủy mã ưu đãi" });
  fireEvent.click(clearBtn);
  expect(screen.queryByText(/Giảm 5\.000đ/)).not.toBeInTheDocument();
  expect(input).toHaveValue("");
});

it.each([503, 409])("refreshes the reserved invoice after checkout %s without repeating checkout", async checkoutStatus => {
  fixture(false, checkoutStatus);
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  fireEvent.click(await screen.findByRole("button", { name: /Áp dụng|Kiểm tra số tiền/i }));
  await screen.findByText(/Phải thanh toán: 15\.000đ/);
  await waitFor(() => expect(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i }));
  expect(await screen.findByRole("link", { name: /Mở payOS/ })).toHaveAttribute("href", payment.checkoutUrl);
  expect(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i })).toBeDisabled();
  expect(mocks.request.mock.calls.some(([method, path]) => method === "GET" && path === base + "/invoices/invoice")).toBe(true);
  expect(mocks.request.mock.calls.filter(([method, path]) => method === "POST" && path.endsWith("/checkout"))).toHaveLength(1);
});

it("clears the obsolete provider error only after server polling confirms payment", async () => {
  const markPaid = fixture(false);
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  fireEvent.click(await screen.findByRole("button", { name: /Áp dụng|Kiểm tra số tiền/i }));
  await screen.findByText(/Phải thanh toán: 15\.000đ/);
  await waitFor(() => expect(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: /Thanh toán gói|Thanh toán ngay|Tạo link thanh toán/i }));
  await screen.findByRole("link", { name: /Mở payOS/ });
  expect(screen.getByRole("alert")).toHaveTextContent("Payment pending");
  markPaid();
  await waitFor(() => expect(screen.getByRole("cell", { name: "PAID" })).toBeInTheDocument(), { timeout: 6500 });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
}, 10000);

it("does not report enforcement disabled after an initial read failure and offers read-only recovery", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  let failed = true;
  mocks.request.mockImplementation((method: string, path: string) => path === base + "/invoices" && failed
    ? Promise.resolve(response({ error: { code: "BILLING_PAYMENT_UNAVAILABLE", message: "Tạm thời không đọc được hóa đơn" } }, 503))
    : successfulRead(method, path));
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Tạm thời không đọc được hóa đơn");
  expect(screen.queryByText("Chế độ thu phí chưa được kích hoạt cho các cửa hàng hiện tại.")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Thanh toán ngay|Tạo link thanh toán/i })).not.toBeInTheDocument();
  failed = false;
  fireEvent.click(screen.getByRole("button", { name: "Tải lại dữ liệu thuê bao" }));
  await screen.findByRole("button", { name: /Áp dụng|Kiểm tra số tiền/i });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(mocks.request.mock.calls.every(([method]) => method === "GET")).toBe(true);
});

it("keeps owner-only finance controls hidden when retry is still forbidden", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => path === base + "/invoices"
    ? Promise.resolve(response({ error: { code: "ACCESS_DENIED", message: "Không có quyền đọc hóa đơn" } }, 403))
    : successfulRead(method, path));
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Không có quyền đọc hóa đơn");
  expect(screen.queryByRole("button", { name: /Thanh toán ngay|Tạo link thanh toán/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tải lại dữ liệu thuê bao" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Không có quyền đọc hóa đơn");
  expect(screen.queryByRole("button", { name: /Áp dụng|Kiểm tra số tiền/i })).not.toBeInTheDocument();
  expect(mocks.request.mock.calls.every(([method]) => method === "GET")).toBe(true);
});

it("uses the same readable keyboard-scrollable table treatment for Seller invoice history", async () => {
  fixture(true);
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  await screen.findByRole("link", { name: /Mở payOS/ });
  const region = screen.getByRole("region", { name: "Lịch sử hóa đơn thuê bao" });
  expect(region).toHaveAttribute("tabindex", "0");
  expect(region).toHaveClass("admin-table-scroll");
  const table = within(region).getByRole("table");
  expect(table).toHaveClass("admin-data-table");
  for (const header of within(table).getAllByRole("columnheader")) expect(header).toHaveAttribute("scope", "col");
});

it("shows a server-confirmed empty catalog without claiming payment success", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => path === "/api/v1/billing/plans"
    ? Promise.resolve(response([])) : successfulRead(method, path));
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  await screen.findByText("Chưa có gói đang bán.");
  expect(screen.queryByRole("button", { name: "Tạo link thanh toán payOS" })).not.toBeInTheDocument();
  expect(screen.queryByText("Đã xác nhận thanh toán")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it.each([
  ["ACTIVE", true], ["TRIALING", true], ["PENDING_PAYMENT", false],
  ["PAST_DUE", false], ["EXPIRED", false], ["CANCELLED", false],
])("renders %s with the server's selling eligibility and never derives payment success from a label", async (status, canSell) => {
  fixture(status === "PENDING_PAYMENT");
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => {
    if (path === base + "/summary") return Promise.resolve(response({ enforced: true, canSell }));
    if (path === base + "/subscription") return Promise.resolve(response({ status, planCode: "MONTHLY",
      cancelAtPeriodEnd: false, periodStart: "2026-10-17T00:00:00Z", periodEnd: "2026-11-17T00:00:00Z" }));
    return successfulRead(method, path);
  });
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);
  await screen.findByText(`Gói hiện tại: MONTHLY — trạng thái: ${status}.`);
  expect(screen.getByText(canSell ? "Cửa hàng đang có quyền mở bán." : "Chưa có thuê bao hợp lệ để mở bán.")).toBeInTheDocument();
  expect(screen.queryByText("Đã xác nhận thanh toán")).not.toBeInTheDocument();
  expect(mocks.request.mock.calls.every(([method]) => method === "GET")).toBe(true);
});

it("clearly displays stacked subscription periods and assurance breakdown when seller paid multiple times", async ({ onTestFinished }) => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-07T00:00:00Z"));
  onTestFinished(() => { clock.mockRestore(); });
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => {
    if (path === base + "/summary") {
      return Promise.resolve(response({ enforced: true, canSell: true, expiry: "2026-11-22T00:00:00Z" }));
    }
    if (path === base + "/subscription") {
      return Promise.resolve(response({
        status: "ACTIVE",
        planCode: "SELLER_STANDARD",
        periodStart: "2026-10-22T00:00:00Z",
        periodEnd: "2026-12-22T00:00:00Z",
        cancelAtPeriodEnd: false,
      }));
    }
    if (path === base + "/invoices") {
      return Promise.resolve(response([
        {
          invoiceId: "inv-2",
          invoiceNumber: "CB-4000000002",
          amountVnd: 10000,
          status: "PAID",
          periodStart: futureIso(15),
          periodEnd: futureIso(45),
        },
        {
          invoiceId: "inv-1",
          invoiceNumber: "CB-4000000001",
          amountVnd: 10000,
          status: "PAID",
          periodStart: pastIso(15),
          periodEnd: futureIso(15),
        },
      ]));
    }
    return successfulRead(method, path);
  });

  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);

  // 1. Stacked period badge and assurance
  expect(await screen.findByText("Đã cộng dồn chu kỳ tiếp theo")).toBeInTheDocument();
  expect(screen.getByText("Cửa hàng đang có quyền mở bán.")).toBeInTheDocument();
  expect(screen.getByText(/Tiến trình chu kỳ đã thanh toán/)).toBeInTheDocument();
  expect(screen.getByText("Kỳ 1 · Đang sử dụng")).toBeInTheDocument();
  expect(screen.getByText("Kỳ 2 · Đã thanh toán trước")).toBeInTheDocument();
  expect(screen.getByText(/Quyền mở bán sẽ tự động chuyển tiếp liền mạch/)).toBeInTheDocument();

  // 2. Action buttons and contextual labels
  expect(screen.getByRole("button", { name: /Tắt nhắc gia hạn & dừng sau ngày 22\/12\/2026/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Gia hạn thêm 1 tháng/i })).toBeInTheDocument();
  expect(screen.getByText(/Cộng dồn tiếp nối:/)).toBeInTheDocument();

  // 3. Invoice history table shows period badges
  expect(screen.getByText("Kỳ trả trước (Cộng dồn)")).toBeInTheDocument();
});

it("opens confirmation alert dialog and finance case modal instead of browser native popups", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => {
    if (path === base + "/summary") {
      return Promise.resolve(response({ enforced: true, canSell: true, expiry: "2026-11-22T00:00:00Z" }));
    }
    if (path === base + "/subscription") {
      return Promise.resolve(response({
        status: "ACTIVE",
        planCode: "SELLER_STANDARD",
        periodStart: "2026-10-22T00:00:00Z",
        periodEnd: "2026-12-22T00:00:00Z",
        cancelAtPeriodEnd: false,
      }));
    }
    if (path === base + "/invoices") {
      return Promise.resolve(response([
        {
          invoiceId: "inv-1",
          invoiceNumber: "CB-4000000001",
          amountVnd: 10000,
          status: "PAID",
          periodStart: "2026-10-22T00:00:00Z",
          periodEnd: "2026-11-22T00:00:00Z",
        },
      ]));
    }
    return successfulRead(method, path);
  });

  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);

  // 1. Click "Tắt nhắc gia hạn & dừng sau ngày..." -> opens AlertDialog confirmation, not window.confirm
  const cancelBtn = await screen.findByRole("button", { name: /Tắt nhắc gia hạn & dừng sau ngày 22\/12\/2026/ });
  fireEvent.click(cancelBtn);

  expect(screen.getByRole("heading", { name: "Xác nhận dừng gia hạn kỳ sau" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Giữ nguyên" })).toBeInTheDocument();
  const confirmStopBtn = screen.getByRole("button", { name: "Tắt nhắc gia hạn" });
  expect(confirmStopBtn).toBeInTheDocument();

  // Close confirmation
  fireEvent.click(screen.getByRole("button", { name: "Giữ nguyên" }));
  expect(screen.queryByRole("heading", { name: "Xác nhận dừng gia hạn kỳ sau" })).not.toBeInTheDocument();

  // 2. Click "Hoàn phí" -> opens Modal instead of window.prompt
  const refundBtn = screen.getByRole("button", { name: "Hoàn phí" });
  fireEvent.click(refundBtn);

  expect(screen.getByRole("heading", { name: "Yêu cầu hoàn phí hóa đơn" })).toBeInTheDocument();
  expect(screen.getByPlaceholderText(/Nhập chi tiết lý do muốn hoàn phí/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Gửi yêu cầu" })).toBeDisabled();

  // Close finance case modal
  fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
  expect(screen.queryByRole("heading", { name: "Yêu cầu hoàn phí hóa đơn" })).not.toBeInTheDocument();
});

it("displays 'Thanh toán gói [Tên gói]' and new activation notice when merchant has no active subscription", async () => {
  fixture(false);
  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);

  const ctaBtn = await screen.findByRole("button", { name: /Thanh toán gói Monthly/i });
  expect(ctaBtn).toBeInTheDocument();
  expect(screen.getByText(/sẽ được kích hoạt mở bán ngay sau khi thanh toán thành công/i)).toBeInTheDocument();
});

it("displays grace period alert and status badge when merchant subscription is PAST_DUE", async () => {
  fixture(false);
  const successfulRead = mocks.request.getMockImplementation()!;
  mocks.request.mockImplementation((method: string, path: string) => {
    if (path === base + "/summary") {
      return Promise.resolve(response({
        enforced: true,
        canSell: true,
        reasonCode: "GRACE_PERIOD_READ_ONLY",
        expiry: "2026-11-05T00:00:00Z",
      }));
    }
    if (path === base + "/subscription") {
      return Promise.resolve(response({
        status: "PAST_DUE",
        planCode: "MONTHLY",
        periodStart: "2026-09-22T00:00:00Z",
        periodEnd: "2026-10-22T00:00:00Z",
        cancelAtPeriodEnd: false,
      }));
    }
    return successfulRead(method, path);
  });

  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);

  expect(await screen.findByText("Thời gian ân hạn")).toBeInTheDocument();
  expect(screen.getByText(/Bạn vẫn có thể mở bán và nhận đơn bình thường/)).toBeInTheDocument();
});

it("restores pending checkout QR and payOS link from sessionStorage after page reload", async () => {
  fixture(true);
  window.sessionStorage.setItem(
    "covie_checkout_shop",
    JSON.stringify({
      invoiceId: "invoice",
      orderCode: 4000000000,
      amountVnd: 15000,
      checkoutUrl: "https://pay.payos.vn/web/recovered-session",
      qrPayload: "signed-session-qr",
      expiresAt: futureIso(1),
      invoiceStatus: "PENDING_PAYMENT",
    })
  );

  render(<SellerBillingPanel merchantId="shop" merchantName="Shop" />);

  expect(await screen.findByRole("img")).toBeInTheDocument();
  expect(mocks.qr).toHaveBeenCalledWith("signed-session-qr", expect.anything());
  expect(screen.getByRole("link", { name: "Mở payOS để thanh toán" })).toHaveAttribute(
    "href",
    "https://pay.payos.vn/web/recovered"
  );
  window.sessionStorage.clear();
});



