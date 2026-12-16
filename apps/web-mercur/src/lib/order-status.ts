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
  COMPLETED: { label: 'Hoàn tất', tone: 'emerald' },
  REJECTED: { label: 'Đã từ chối', tone: 'red' },
  CANCELLED_BEFORE_CONFIRMATION: { label: 'Đã hủy trước xác nhận', tone: 'slate' },
  CANCELLED_AFTER_CONFIRMATION: { label: 'Đã hủy sau xác nhận', tone: 'red' },
  CANCELLED_BY_BUYER: { label: 'Người mua đã hủy', tone: 'slate' },
  CANCELLED_BY_SELLER: { label: 'Cửa hàng đã hủy', tone: 'red' },
  CANCELLED_BY_ADMIN: { label: 'Quản trị đã hủy', tone: 'red' },
  CANCELLED: { label: 'Đã hủy', tone: 'slate' },
  CANCELLATION_REQUESTED: { label: 'Đang yêu cầu hủy', tone: 'amber' },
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
      return 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]';
    case 'amber':
      return 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]';
    case 'red':
      return 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]';
    case 'blue':
      return 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]';
    default:
      return 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]';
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
  if (key.startsWith('CANCEL') || key === 'REJECTED' || key === 'EXPIRED') {
    return formatOrderStatusVi(key);
  }
  return 'Đang chờ cửa hàng xác nhận';
}
