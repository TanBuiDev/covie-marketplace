/**
 * Single source of truth for Vietnamese business enum & role labels, semantic tones,
 * and validity predicates across Storefront, Buyer, Seller, and Admin screens.
 *
 * Strictly synchronized with backend Java contracts:
 * - `vn.covie.orders.model.OrderStatus` (17 canonical statuses)
 * - `vn.covie.merchants.model.MerchantRole` (`OWNER`, `MANAGER`, `STAFF`)
 * - `vn.covie.admin.application.AdminAnalyticsService` / `MerchantAnalyticsService`
 */

export type OrderStatusTone = 'emerald' | 'amber' | 'red' | 'blue' | 'slate';
export type MercurStatusTone = 'neutral' | 'green' | 'blue' | 'orange' | 'red' | 'purple';

export const CANONICAL_ORDER_STATUSES = [
  'PENDING_CONFIRMATION',
  'CONFIRMED',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'AWAITING_BUYER_CONFIRMATION',
  'CANCELLATION_REQUESTED',
  'DELIVERY_ISSUE_REPORTED',
  'SERVICE_ISSUE_REPORTED',
  'BUYER_NO_SHOW',
  'NO_SHOW_CONTESTED',
  'COMPLETED',
  'EXPIRED',
  'REJECTED_BY_SELLER',
  'CANCELLED_BEFORE_CONFIRMATION',
  'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
  'CANCELLED_BY_SELLER_AFTER_CONFIRMATION',
  'CLOSED_WITH_ISSUE',
] as const;

export type CanonicalOrderStatus = (typeof CANONICAL_ORDER_STATUSES)[number];

/**
 * Exact set of statuses excluded from Valid Order Value (GMV) in backend
 * `AdminAnalyticsService`, `AdminOperationalReportService`, and `MerchantAnalyticsService`.
 */
export const EXCLUDED_FROM_VALID_VALUE_STATUSES = new Set<string>([
  'EXPIRED',
  'REJECTED_BY_SELLER',
  'CANCELLED_BEFORE_CONFIRMATION',
  'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
  'CANCELLED_BY_SELLER_AFTER_CONFIRMATION',
]);

/** Terminal order statuses that no longer require fulfillment processing (show "Xem chi tiết"). */
export const TERMINAL_ORDER_STATUSES = new Set<string>([
  'COMPLETED',
  'EXPIRED',
  'REJECTED_BY_SELLER',
  'CANCELLED_BEFORE_CONFIRMATION',
  'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
  'CANCELLED_BY_SELLER_AFTER_CONFIRMATION',
  'CLOSED_WITH_ISSUE',
]);

const ORDER_STATUS_META: Record<
  string,
  { label: string; shortLabel: string; tone: OrderStatusTone; mercurTone: MercurStatusTone; chartColor: string }
> = {
  // 17 canonical vn.covie.orders.model.OrderStatus values
  PENDING_CONFIRMATION: {
    label: 'Chờ xác nhận',
    shortLabel: 'Chờ xác nhận',
    tone: 'amber',
    mercurTone: 'orange',
    chartColor: '#d97706',
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    shortLabel: 'Đã xác nhận',
    tone: 'blue',
    mercurTone: 'blue',
    chartColor: '#0284c7',
  },
  OUT_FOR_DELIVERY: {
    label: 'Đang giao hàng',
    shortLabel: 'Đang giao',
    tone: 'blue',
    mercurTone: 'blue',
    chartColor: '#0284c7',
  },
  READY_FOR_PICKUP: {
    label: 'Sẵn sàng lấy hàng',
    shortLabel: 'Chờ lấy hàng',
    tone: 'blue',
    mercurTone: 'blue',
    chartColor: '#0369a1',
  },
  AWAITING_BUYER_CONFIRMATION: {
    label: 'Chờ khách xác nhận',
    shortLabel: 'Chờ khách XN',
    tone: 'blue',
    mercurTone: 'blue',
    chartColor: '#0891b2',
  },
  CANCELLATION_REQUESTED: {
    label: 'Đang yêu cầu hủy',
    shortLabel: 'Yêu cầu hủy',
    tone: 'amber',
    mercurTone: 'orange',
    chartColor: '#ea580c',
  },
  DELIVERY_ISSUE_REPORTED: {
    label: 'Báo sự cố giao hàng',
    shortLabel: 'Sự cố giao',
    tone: 'amber',
    mercurTone: 'orange',
    chartColor: '#d97706',
  },
  SERVICE_ISSUE_REPORTED: {
    label: 'Báo sự cố dịch vụ',
    shortLabel: 'Sự cố dịch vụ',
    tone: 'amber',
    mercurTone: 'orange',
    chartColor: '#d97706',
  },
  BUYER_NO_SHOW: {
    label: 'Khách không đến nhận',
    shortLabel: 'Không đến nhận',
    tone: 'red',
    mercurTone: 'red',
    chartColor: '#dc2626',
  },
  NO_SHOW_CONTESTED: {
    label: 'Khiếu nại không đến nhận',
    shortLabel: 'KN không nhận',
    tone: 'amber',
    mercurTone: 'orange',
    chartColor: '#ea580c',
  },
  COMPLETED: {
    label: 'Hoàn tất',
    shortLabel: 'Hoàn tất',
    tone: 'emerald',
    mercurTone: 'green',
    chartColor: '#047857',
  },
  EXPIRED: {
    label: 'Hết hạn',
    shortLabel: 'Hết hạn',
    tone: 'slate',
    mercurTone: 'neutral',
    chartColor: '#64748b',
  },
  REJECTED_BY_SELLER: {
    label: 'Cửa hàng từ chối',
    shortLabel: 'Từ chối',
    tone: 'red',
    mercurTone: 'red',
    chartColor: '#dc2626',
  },
  CANCELLED_BEFORE_CONFIRMATION: {
    label: 'Đã hủy trước xác nhận',
    shortLabel: 'Hủy trước XN',
    tone: 'slate',
    mercurTone: 'neutral',
    chartColor: '#71717a',
  },
  CANCELLED_BY_BUYER_AFTER_CONFIRMATION: {
    label: 'Khách hủy sau xác nhận',
    shortLabel: 'Khách hủy sau XN',
    tone: 'red',
    mercurTone: 'red',
    chartColor: '#e11d48',
  },
  CANCELLED_BY_SELLER_AFTER_CONFIRMATION: {
    label: 'Cửa hàng hủy sau xác nhận',
    shortLabel: 'Shop hủy sau XN',
    tone: 'red',
    mercurTone: 'red',
    chartColor: '#be123c',
  },
  CLOSED_WITH_ISSUE: {
    label: 'Đóng có sự cố',
    shortLabel: 'Đóng có sự cố',
    tone: 'red',
    mercurTone: 'red',
    chartColor: '#9f1239',
  },

  // Historical / audit-event aliases occasionally present in old fulfillment timeline events
  PREPARING: {
    label: 'Đang chuẩn bị',
    shortLabel: 'Đang chuẩn bị',
    tone: 'blue',
    mercurTone: 'blue',
    chartColor: '#0284c7',
  },
  DELIVERED: {
    label: 'Đã giao hàng',
    shortLabel: 'Đã giao',
    tone: 'emerald',
    mercurTone: 'green',
    chartColor: '#059669',
  },
  SERVICE_PERFORMED: {
    label: 'Đã thực hiện dịch vụ',
    shortLabel: 'Đã làm DV',
    tone: 'blue',
    mercurTone: 'blue',
    chartColor: '#0891b2',
  },
};

export function isOrderExcludedFromValidValue(status?: string | null): boolean {
  if (!status) return false;
  return EXCLUDED_FROM_VALID_VALUE_STATUSES.has(status.toUpperCase());
}

export function isTerminalOrderStatus(status?: string | null): boolean {
  if (!status) return false;
  return TERMINAL_ORDER_STATUSES.has(status.toUpperCase());
}

export function getOrderStatusMeta(status?: string | null): {
  label: string;
  shortLabel: string;
  tone: OrderStatusTone;
  mercurTone: MercurStatusTone;
  chartColor: string;
  known: boolean;
} {
  if (!status || !status.trim()) {
    return {
      label: 'Chưa xác định',
      shortLabel: 'Chưa xác định',
      tone: 'slate',
      mercurTone: 'neutral',
      chartColor: '#64748b',
      known: false,
    };
  }
  const key = status.trim().toUpperCase();
  const meta = ORDER_STATUS_META[key];
  if (!meta) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`[CoVie] Unmapped OrderStatus received in UI: "${status}"`);
    }
    return {
      label: 'Chưa xác định',
      shortLabel: 'Chưa xác định',
      tone: 'slate',
      mercurTone: 'neutral',
      chartColor: '#64748b',
      known: false,
    };
  }
  return { ...meta, known: true };
}

export function formatOrderStatusVi(status?: string | null): string {
  return getOrderStatusMeta(status).label;
}

export function getOrderStatusBadgeClass(status?: string | null): string {
  const { tone } = getOrderStatusMeta(status);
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

export function getServiceScheduleStatusVi(status?: string | null): string {
  const key = (status || '').toUpperCase();
  if (key === 'CONFIRMED' || key === 'SERVICE_PERFORMED' || key === 'COMPLETED') {
    return 'Đã xác nhận lịch';
  }
  if (key.startsWith('CANCEL') || key.startsWith('REJECT') || key === 'EXPIRED' || key === 'CLOSED_WITH_ISSUE') {
    return formatOrderStatusVi(key);
  }
  if (key === 'PENDING_CONFIRMATION') {
    return 'Đang chờ cửa hàng xác nhận';
  }
  return formatOrderStatusVi(key);
}

/** Unified Vietnamese labels for MerchantRole (`OWNER`, `MANAGER`, `STAFF`). */
const MERCHANT_ROLE_VI: Record<string, string> = {
  OWNER: 'Chủ cửa hàng',
  MANAGER: 'Quản lý',
  STAFF: 'Nhân viên',
};

export function formatMerchantRoleVi(role?: string | null): string {
  if (!role || !role.trim()) return 'Chưa xác định';
  return MERCHANT_ROLE_VI[role.trim().toUpperCase()] ?? 'Chưa xác định';
}

/** Unified Vietnamese labels for MerchantProfile status. */
const MERCHANT_STATUS_VI: Record<string, { label: string; mercurTone: MercurStatusTone }> = {
  ACTIVE: { label: 'Đang hoạt động', mercurTone: 'green' },
  PENDING: { label: 'Chờ duyệt', mercurTone: 'orange' },
  SUSPENDED: { label: 'Tạm ngưng', mercurTone: 'red' },
  CLOSED: { label: 'Đã đóng cửa', mercurTone: 'neutral' },
};

export function formatMerchantStatusVi(status?: string | null): {
  label: string;
  mercurTone: MercurStatusTone;
} {
  if (!status || !status.trim()) return { label: 'Chưa xác định', mercurTone: 'neutral' };
  return (
    MERCHANT_STATUS_VI[status.trim().toUpperCase()] ?? {
      label: 'Chưa xác định',
      mercurTone: 'neutral',
    }
  );
}

/** Unified Vietnamese labels for Billing Invoice status. */
const INVOICE_STATUS_VI: Record<string, { label: string; mercurTone: MercurStatusTone }> = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', mercurTone: 'orange' },
  EXPIRED: { label: 'Đã hết hạn', mercurTone: 'neutral' },
  REFUNDED: { label: 'Đã hoàn tiền', mercurTone: 'neutral' },
  PAID: { label: 'Đã thanh toán', mercurTone: 'green' },
  PENDING: { label: 'Chờ thanh toán', mercurTone: 'orange' },
  OPEN: { label: 'Đang mở', mercurTone: 'orange' },
  OVERDUE: { label: 'Quá hạn', mercurTone: 'red' },
  CANCELLED: { label: 'Đã hủy', mercurTone: 'neutral' },
  VOID: { label: 'Đã hủy bỏ', mercurTone: 'neutral' },
  FAILED: { label: 'Thất bại', mercurTone: 'red' },
};

export function formatInvoiceStatusVi(status?: string | null): {
  label: string;
  mercurTone: MercurStatusTone;
} {
  if (!status || !status.trim()) return { label: 'Chưa xác định', mercurTone: 'neutral' };
  return (
    INVOICE_STATUS_VI[status.trim().toUpperCase()] ?? {
      label: 'Chưa xác định',
      mercurTone: 'neutral',
    }
  );
}

/** Unified Vietnamese labels for Catalog listing status. */
const LISTING_STATUS_VI: Record<string, { label: string; mercurTone: MercurStatusTone }> = {
  ACTIVE: { label: 'Đang mở bán', mercurTone: 'green' },
  DRAFT: { label: 'Bản nháp', mercurTone: 'neutral' },
  PAUSED: { label: 'Tạm ngưng', mercurTone: 'orange' },
  ARCHIVED: { label: 'Đã lưu trữ', mercurTone: 'red' },
};

export function formatListingStatusVi(status?: string | null): {
  label: string;
  mercurTone: MercurStatusTone;
} {
  if (!status || !status.trim()) return { label: 'Chưa xác định', mercurTone: 'neutral' };
  return (
    LISTING_STATUS_VI[status.trim().toUpperCase()] ?? {
      label: 'Chưa xác định',
      mercurTone: 'neutral',
    }
  );
}

/** Unified Vietnamese labels for Location / Coverage / Policy status. */
const LOCATION_STATUS_VI: Record<string, { label: string; mercurTone: MercurStatusTone }> = {
  ACTIVE: { label: 'Đang hoạt động', mercurTone: 'green' },
  INACTIVE: { label: 'Tạm ngưng', mercurTone: 'neutral' },
  PAUSED: { label: 'Tạm ngưng', mercurTone: 'orange' },
  DISABLED: { label: 'Đã tắt', mercurTone: 'neutral' },
  ARCHIVED: { label: 'Đã lưu trữ', mercurTone: 'red' },
};

export function formatLocationStatusVi(status?: string | null): {
  label: string;
  mercurTone: MercurStatusTone;
} {
  if (!status || !status.trim()) return { label: 'Chưa xác định', mercurTone: 'neutral' };
  return (
    LOCATION_STATUS_VI[status.trim().toUpperCase()] ?? {
      label: 'Chưa xác định',
      mercurTone: 'neutral',
    }
  );
}

/** Unified Vietnamese labels for Moderation status. */
const MODERATION_STATUS_VI: Record<string, { label: string; mercurTone: MercurStatusTone }> = {
  NOT_REQUIRED: { label: 'Không cần duyệt', mercurTone: 'neutral' },
  PENDING: { label: 'Chờ duyệt', mercurTone: 'orange' },
  APPROVED: { label: 'Đã duyệt', mercurTone: 'green' },
  REJECTED: { label: 'Từ chối duyệt', mercurTone: 'red' },
  HIDDEN: { label: 'Đang ẩn', mercurTone: 'red' },
};

export function formatModerationStatusVi(status?: string | null): {
  label: string;
  mercurTone: MercurStatusTone;
} {
  if (!status || !status.trim()) return { label: 'Chưa xác định', mercurTone: 'neutral' };
  return (
    MODERATION_STATUS_VI[status.trim().toUpperCase()] ?? {
      label: 'Chưa xác định',
      mercurTone: 'neutral',
    }
  );
}

/** Unified Vietnamese labels for Shipping Policy mode. */
const SHIPPING_MODE_VI: Record<string, string> = {
  FREE: 'Miễn phí giao hàng',
  FIXED: 'Phí giao cố định',
  CONDITIONAL: 'Miễn phí theo giá trị đơn',
  NEGOTIATED: 'Phí giao hàng thỏa thuận',
  NOT_APPLICABLE: 'Không áp dụng giao hàng',
};

export function formatShippingModeVi(mode?: string | null): string {
  if (!mode || !mode.trim()) return 'Chưa xác định';
  return SHIPPING_MODE_VI[mode.trim().toUpperCase()] ?? 'Chưa xác định';
}
