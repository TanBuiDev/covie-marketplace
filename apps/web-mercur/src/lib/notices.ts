import { formatOrderStatusVi } from './order-status';

export type Notice = {
  id: string;
  type?: string;
  read?: boolean;
  readAt?: string | null;
  createdAt?: string;
  title?: string;
  body?: string;
  deepLink?: string | null;
  data?: {
    noticeKind?: string;
    seller?: boolean;
    orderCode?: string;
    orderId?: string;
    status?: string;
    room?: string;
    needRequestId?: string;
    appointment?: boolean;
    start?: string;
    proposed?: string;
    reminder?: boolean;
  };
};
const names: Record<string, string> = {
  ORDER_NEW: 'Bạn có đơn hàng mới',
  ORDER_CONFIRMED: 'Đơn hàng đã được xác nhận',
  ORDER_REJECTED: 'Cửa hàng đã từ chối đơn',
  ORDER_EXPIRED: 'Đơn hàng hết hạn',
  ORDER_CANCELLED: 'Đơn hàng đã hủy',
  ORDER_CANCELLATION_REQUESTED: 'Có yêu cầu hủy đơn',
  ORDER_CANCELLATION_RESPONDED: 'Yêu cầu hủy đơn đã có phản hồi',
  ORDER_FULFILLMENT_UPDATED: 'Tiến trình đơn hàng đã thay đổi',
  ORDER_ISSUE_REPORTED: 'Đã báo sự cố đơn hàng',
  ORDER_COMPLETED: 'Đơn hàng đã hoàn tất',
  ORDER_CLOSED_WITH_ISSUE: 'Đơn hàng đã đóng sau sự cố',
  CHAT_MESSAGE: 'Bạn có tin nhắn mới',
  NEED_MATCH_AVAILABLE: 'Có nhu cầu phù hợp với cửa hàng',
  NEED_RESPONSE_RECEIVED: 'Bạn có báo giá mới',
  NEED_RESPONSE_UPDATED: 'Báo giá đã thay đổi',
  NEED_RESPONSE_WITHDRAWN: 'Cửa hàng đã rút báo giá',
  NEED_FULFILLED: 'Nhu cầu đã được đáp ứng',
  NEED_EXPIRED: 'Nhu cầu hết hạn',
  REVIEW_RECEIVED: 'Khách hàng vừa đánh giá',
  MODERATION_UPDATED: 'Cập nhật kiểm duyệt',
  ACCOUNT_SUSPENDED: 'Tài khoản tạm ngừng',
  ACCOUNT_RESTORED: 'Tài khoản đã khôi phục',
  MERCHANT_SUSPENDED: 'Cửa hàng tạm ngừng',
  MERCHANT_RESTORED: 'Cửa hàng đã khôi phục',
  BILLING_PAYMENT_RECEIVED: 'Đã nhận thanh toán gói',
  BILLING_RENEWAL_REMINDER: 'Sắp đến hạn gia hạn gói',
  BILLING_SUBSCRIPTION_EXPIRED: 'Gói đăng ký hết hạn'
};
export function display(n: Notice): Notice {
  const d = n.data || {},
    t = n.type || '';
  if (t === 'BILLING_RENEWAL_REMINDER' && d.noticeKind === 'PRICE_CHANGED') {
    return {
      ...n,
      title: 'Bảng giá thuê bao được cập nhật',
      body: 'Xem bảng giá và ngày áp dụng mới. Kỳ đã thanh toán không thay đổi. CoVie không tự động thu phí.',
      deepLink: '/seller/billing'
    };
  }
  const seller =
    d.seller ??
    ['ORDER_NEW', 'ORDER_CANCELLATION_REQUESTED', 'ORDER_ISSUE_REPORTED', 'REVIEW_RECEIVED'].includes(t);
  const id = (v: string) => encodeURIComponent(v);
  const deepLink = d.room
    ? (seller ? '/seller/messages' : '/messages') + '?room=' + id(d.room)
    : d.orderId
      ? (seller ? '/seller/orders/' : '/orders/') + id(d.orderId)
      : t === 'NEED_MATCH_AVAILABLE'
        ? '/seller/needs'
        : d.needRequestId
          ? '/needs/' + id(d.needRequestId)
          : null;
  const date = d.proposed || d.start;
  const title = d.appointment
    ? d.reminder
      ? 'Sắp đến giờ hẹn dịch vụ'
      : d.proposed
        ? 'Đề xuất đổi lịch dịch vụ'
        : 'Lịch hẹn đã cập nhật'
    : names[t] || n.title || 'Thông báo từ CoVie';
  const body = date
    ? new Date(date).toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'short',
        timeStyle: 'short'
      })
    : d.room
      ? seller
        ? 'Khách hàng đã nhắn cho cửa hàng.'
        : 'Cửa hàng đã nhắn cho bạn.'
      : [d.orderCode, d.status && formatOrderStatusVi(d.status)].filter(Boolean).join(' · ') || n.body;
  return { ...n, title, body, deepLink };
}
