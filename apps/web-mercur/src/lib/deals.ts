import { formatVnd } from './covie-api';

export const kinds = {
  VOUCHER: 'Voucher cửa hàng',
  SALE: 'Giảm giá theo giờ',
  COMBO: 'Combo sản phẩm',
  BULK: 'Mua nhiều giảm giá',
  SHIPPING: 'Miễn phí giao hàng',
  RETURNING: 'Tri ân khách cũ'
};
export type Kind = keyof typeof kinds;
export type Deal = {
  id: string;
  merchantId: string;
  merchantName: string;
  code: string;
  title: string;
  kind: Kind;
  discountType: string;
  discountValue: number;
  minimum: number;
  minQuantity: number;
  startsAt: string;
  endsAt: string;
  state: string;
  itemIds: string[];
};
export type Offer = { deal: Deal; products: Record<string, string> };
export type Feed = { enabled: boolean; offers: Offer[] };
export type Saving = {
  title: string;
  code: string;
  kind: Kind;
  itemDiscount: number;
  shippingDiscount: number;
  originalFee?: number;
  originalSubtotal: number;
};
export const date = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
export const benefit = (d: Pick<Deal, 'kind' | 'discountType' | 'discountValue'>) =>
  d.kind === 'SHIPPING'
    ? 'Miễn phí giao hàng'
    : 'Giảm ' + (d.discountType === 'PERCENT' ? d.discountValue + '%' : formatVnd(d.discountValue));
export const rule = (kind: Kind, n: number) =>
  ({
    VOUCHER: 'Nhập mã khi thanh toán.',
    SALE: 'Tự động giảm trong thời gian diễn ra chương trình.',
    COMBO:
      'Mua đủ các món. Giảm một bộ mỗi đơn, tính theo phiên bản có giá thấp nhất trong giỏ cho từng món.',
    BULK: 'Từ ' + n + ' đơn vị cùng một mặt hàng, tính cả các phiên bản khác nhau.',
    SHIPPING: 'Áp dụng khi cửa hàng giao hàng và đã có phí giao cụ thể.',
    RETURNING: 'Dành cho khách có ít nhất một đơn hoàn tất tại cửa hàng.'
  })[kind];
