/**
 * Unified Vietnamese order status labels & semantic badge tones across
 * Buyer, Seller, and Admin screens.
 */

export type OrderStatusTone = 'emerald' | 'amber' | 'red' | 'blue' | 'slate';

const ORDER_STATUS_VI: Record<string, { label: string; tone: OrderStatusTone }> = {
  PENDING_CONFIRMATION: { label: 'Chờ xác nhận', tone: 'amber' },
  PENDING: { label: 'Chờ xác nhận', tone: 'amber' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'emerald' },
  PREPARING: { label: 'Đang chuẩn bị', tone: 'blue' },
  OUT_FOR_DELIVERY: { label: 'Đang giao hàng', tone: 'blue' },
  DELIVERED: { label: 'Đã giao hàng', tone: 'emerald' },
  READY_FOR_PICKUP: { label: 'Sẵn sàng lấy hàng', tone: 'blue' },
  SERVICE_PERFORMED: { label: 'Đã thực hiện dịch vụ', tone: 'blue' },
  AWAITING_BUYER_CONFIRMATION: { label: 'Chờ khách xác nhận', tone: 'blue' },
  COMPLETED: { label: 'Hoàn tất', tone: 'emerald' },
  REJECTED: { label: 'Đã từ chối', tone: 'red' },
  REJECTED_BY_SELLER: { label: 'Cửa hàng từ chối', tone: 'red' },
  CANCELLED_BEFORE_CONFIRMATION: { label: 'Đã hủy trước xác nhận', tone: 'slate' },
  CANCELLED_AFTER_CONFIRMATION: { label: 'Đã hủy sau xác nhận', tone: 'red' },
  CANCELLED_BY_BUYER: { label: 'Người mua đã hủy', tone: 'slate' },
  CANCELLED_BY_BUYER_AFTER_CONFIRMATION: { label: 'Khách hủy sau xác nhận', tone: 'red' },
  CANCELLED_BY_SELLER: { label: 'Cửa hàng đã hủy', tone: 'red' },
  CANCELLED_BY_MERCHANT: { label: 'Cửa hàng đã hủy', tone: 'red' },
  CANCELLED_BY_ADMIN: { label: 'Quản trị đã hủy', tone: 'red' },
  CANCELLED: { label: 'Đã hủy', tone: 'slate' },
  CANCELLATION_REQUESTED: { label: 'Đang yêu cầu hủy', tone: 'amber' },
  BUYER_NO_SHOW: { label: 'Khách không đến nhận', tone: 'red' },
  NO_SHOW_CONTESTED: { label: 'Khiếu nại không đến nhận', tone: 'amber' },
  DELIVERY_ISSUE_REPORTED: { label: 'Báo sự cố giao hàng', tone: 'amber' },
  SERVICE_ISSUE_REPORTED: { label: 'Báo sự cố dịch vụ', tone: 'amber' },
  EXPIRED: { label: 'Hết hạn', tone: 'slate' },
  DISPUTED: { label: 'Đang khiếu nại', tone: 'red' },
};

export function formatOrderStatusVi(status?: string | null): string {
  if (!status) return 'Chờ xác nhận';
  const key = status.toUpperCase();
  return ORDER_STATUS_VI[key]?.label || status;
}

export function getOrderStatusBadgeClass(status?: string | null): string {
  const key = (status || 'PENDING_CONFIRMATION').toUpperCase();
  const tone = ORDER_STATUS_VI[key]?.tone || 'slate';
  switch (tone) {
    case 'emerald':
      return 'bg-[#E7F4EA] text-[#245B38] border border-[#C3E2CB]';
    case 'amber':
      return 'bg-[#FFF1CF] text-[#704800] border border-[#EED394]';
    case 'red':
      return 'bg-[#FCEBE7] text-[#942F28] border border-[#ECC6BD]';
    case 'blue':
      return 'bg-[#EAF1F5] text-[#305369] border border-[#C6D8E3]';
    default:
      return 'bg-[#EFEDE8] text-[#555C54] border border-[#DEDAD1]';
  }
}

/**
 * Truthful service scheduling status label derived strictly from server order state.
 * Only displays "Đã xác nhận lịch" once the backend confirms the order.
 */
export function getServiceScheduleStatusVi(status?: string | null): string {
  const key = (status || '').toUpperCase();
  if (key === 'CONFIRMED' || key === 'SERVICE_PERFORMED' || key === 'COMPLETED') {
    return 'Đã xác nhận lịch';
  }
  if (key.startsWith('CANCEL') || key.startsWith('REJECT') || key === 'EXPIRED') {
    return formatOrderStatusVi(key);
  }
  return 'Đang chờ cửa hàng xác nhận';
}
