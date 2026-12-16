/**
 * Maps raw backend billing error messages or codes to user-friendly Vietnamese text.
 */
export function formatBillingError(error: unknown, fallback = "Đã có lỗi xảy ra. Vui lòng thử lại."): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : String(error);
  const normalized = raw.trim();

  // Voucher specific backend errors
  if (normalized.includes("Subscription promotion is unavailable")) {
    return "Mã ưu đãi không tồn tại hoặc đã ngừng áp dụng.";
  }
  if (normalized.includes("Subscription promotion redemption limit reached")) {
    return "Mã ưu đãi đã hết lượt sử dụng.";
  }
  if (normalized.includes("Subscription promotion is not valid for this plan and date")) {
    return "Mã ưu đãi không áp dụng cho gói này hoặc đã hết hạn.";
  }
  if (normalized.includes("Subscription promotion is already disabled or unknown")) {
    return "Mã ưu đãi đã bị tạm ngưng hoặc không hợp lệ.";
  }
  if (normalized.includes("Subscription promotion code already exists")) {
    return "Mã ưu đãi này đã tồn tại.";
  }
  if (
    normalized.includes("Invalid reserved promotion") ||
    normalized.includes("Invalid price for a discounted checkout") ||
    normalized.includes("Promotion would produce invalid amount")
  ) {
    return "Mã ưu đãi không hợp lệ cho đơn hàng này.";
  }

  // Checkout & System errors
  if (normalized.includes("BILLING_PAYMENT_UNAVAILABLE")) {
    return "Đang có giao dịch chờ thanh toán. Vui lòng thanh toán hoặc đợi giao dịch kết thúc.";
  }

  return raw;
}
