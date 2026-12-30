type CheckoutErrorResult = { status?: number; data?: unknown; error?: string };
type ErrorContext = { pickupAvailable?: boolean; fallback?: string };

/** Customer wording for rejected checkout/quote requests. Do not echo raw API diagnostics. */
export function checkoutErrorMessage(response?: CheckoutErrorResult, context: ErrorContext = {}): string {
  const payload = response?.data as {error?: {code?: string; message?: string}; code?: string; message?: string} | null;
  const code = payload?.error?.code ?? payload?.code;
  const message = payload?.error?.message ?? payload?.message ?? response?.error;
  const alternate = context.pickupAvailable
    ? ' Hãy chọn tự đến lấy tại cửa hàng nếu phù hợp, hoặc liên hệ cửa hàng.'
    : ' Vui lòng liên hệ cửa hàng hoặc thử lại sau.';
  if ((code === 'CHECKOUT_LOCATION_UNAVAILABLE' && message === 'Shipping policy unavailable.')
    || code === 'CHECKOUT_SHIPPING_POLICY_UNAVAILABLE') {
    return 'Cửa hàng chưa thiết lập chính sách giao tận nơi nên chưa thể tính phí giao hàng.' + alternate;
  }
  if (code === 'CHECKOUT_LOCATION_UNAVAILABLE') return 'Chi nhánh này hiện không thể tiếp nhận đơn hàng. Hãy kiểm tra lại lựa chọn.';
  if (code === 'CHECKOUT_FULFILLMENT_NOT_SUPPORTED') {
    if (message === 'Delivery address is unavailable.') return 'Địa chỉ nhận hàng không còn khả dụng. Hãy chọn địa chỉ khác.';
    if (message === 'Destination is outside the supported coverage area.') return 'Địa chỉ nằm ngoài khu vực phục vụ của cửa hàng.' + alternate;
    if (message === 'Order does not meet the branch minimum delivery amount.') return 'Giá trị đơn hàng chưa đạt mức tối thiểu để được giao tận nơi.' + alternate;
    return 'Hình thức giao nhận đã chọn hiện không khả dụng. Hãy chọn lại nếu có lựa chọn khác.';
  }
  if (code === 'CHECKOUT_ITEM_UNAVAILABLE') return 'Mặt hàng đã thay đổi hoặc không còn khả dụng. Hãy kiểm tra lại giỏ hàng.';
  if (code === 'CHECKOUT_ITEMS_INVALID') return 'Sản phẩm hoặc số lượng đã chọn không hợp lệ. Hãy kiểm tra lại giỏ hàng.';
  if (code === 'CHECKOUT_CHANGED' || code === 'CHECKOUT_SESSION_EXPIRED' || code === 'CHECKOUT_SESSION_INVALID')
    return 'Thông tin đơn hàng hoặc báo giá vừa thay đổi. Vui lòng kiểm tra và lấy lại báo giá.';
  if (code === 'CHECKOUT_SOURCE_INVALID') return 'Thông tin đặt hàng chưa đầy đủ hoặc không hợp lệ. Hãy kiểm tra lại lựa chọn.';
  if (response?.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
  if (response?.status === 429) return 'Bạn đang gửi quá nhiều yêu cầu. Vui lòng chờ và thử lại.';
  return context.fallback ?? 'Không thể xác minh chi phí. Vui lòng thử lại.';
}
