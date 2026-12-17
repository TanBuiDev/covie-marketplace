'use client';

import * as React from 'react';
import { IconFlask } from '@tabler/icons-react';
import { Badge } from '@/components/admin-core/ui/badge';

/**
 * Isolated Marketplace Admin demo state store for Phase 03 / Phase 04 UI workflows
 * whose backend endpoints do not exist yet (strictly marked as MOCK_DEV, never calling
 * real production payment, payout, refund, notification, or role mutation APIs).
 */
export function DemoScopeNotice({
  code,
  detail,
}: {
  code: string;
  detail: string;
}) {
  return (
    <div
      data-testid="admin-demo-scope-banner"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
    >
      <Badge
        variant="secondary"
        className="h-auto max-w-full gap-1 whitespace-normal bg-amber-500/20 py-0.5 text-left text-amber-900 dark:text-amber-200"
      >
        <IconFlask className="size-3 shrink-0" />
        <span>Dữ liệu mô phỏng – không tác động hệ thống thật ({code})</span>
      </Badge>
      <span>{detail}</span>
    </div>
  );
}

export interface DemoSupportTicket {
  id: string;
  subject: string;
  requester: string;
  role: 'BUYER' | 'SELLER';
  category: 'ORDER_DISPUTE' | 'DELIVERY' | 'ACCOUNT' | 'BILLING';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING' | 'RESOLVED';
  assignee: string;
  updatedAt: string;
  messages: Array<{ sender: string; body: string; internal?: boolean; at: string }>;
}

export interface DemoCoupon {
  id: string;
  code: string;
  name: string;
  discountType: 'PERCENT' | 'FIXED_VND';
  value: number;
  minOrderVnd: number;
  usageCount: number;
  usageLimit: number;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED';
  endsAt: string;
}

export interface DemoCampaignBanner {
  id: string;
  title: string;
  slot: 'HERO_TOP' | 'HOME_COLLECTION' | 'CATEGORY_STRIP' | 'SITE_NOTICE';
  active: boolean;
  schedule: string;
  clicks: number;
}

export interface DemoCommissionRule {
  id: string;
  category: string;
  ratePct: number;
  serviceFeeVnd: number;
  settlementCycle: string;
  status: 'DRAFT_POLICY' | 'ACTIVE_DEMO';
}

export interface DemoPayoutItem {
  id: string;
  merchantName: string;
  period: string;
  grossVnd: number;
  commissionVnd: number;
  netVnd: number;
  status: 'PENDING_APPROVAL' | 'SCHEDULED' | 'SETTLED_DEMO';
}

export interface DemoDisputeItem {
  id: string;
  orderCode: string;
  buyerName: string;
  merchantName: string;
  type: 'RETURN_REFUND' | 'ORDER_DISPUTE';
  amountVnd: number;
  reason: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_DEMO';
  openedAt: string;
}

export const INITIAL_DEMO_TICKETS: DemoSupportTicket[] = [
  {
    id: 'TK-2026-0101',
    subject: 'Khách phản ánh giao chậm khung giờ sáng tại Vinhomes Grand Park',
    requester: 'Minh Buyer',
    role: 'BUYER',
    category: 'DELIVERY',
    priority: 'HIGH',
    status: 'OPEN',
    assignee: 'CSKH Khu vực Đông',
    updatedAt: '17/12/2026 09:15',
    messages: [
      {
        sender: 'Minh Buyer',
        body: 'Đơn #UI-ORD-1222 hẹn giao trước 10h nhưng hiện chưa thấy shipper liên hệ.',
        at: '17/12/2026 09:10',
      },
      {
        sender: 'Admin CoVie',
        body: 'Đã kiểm tra trạng thái đơn và nhắn cửa hàng Chợ Xanh xác nhận tuyến giao.',
        internal: true,
        at: '17/12/2026 09:15',
      },
    ],
  },
  {
    id: 'TK-2026-0102',
    subject: 'Đối tác hỏi hướng dẫn xác minh chi nhánh thứ hai tại Thủ Đức',
    requester: 'Cửa hàng Chợ Xanh',
    role: 'SELLER',
    category: 'ACCOUNT',
    priority: 'MEDIUM',
    status: 'IN_PROGRESS',
    assignee: 'Vận hành Đối tác',
    updatedAt: '16/12/2026 16:40',
    messages: [
      {
        sender: 'Cửa hàng Chợ Xanh',
        body: 'Shop muốn thêm chi nhánh S5.02 để mở rộng bán kính giao hàng tươi sống.',
        at: '16/12/2026 16:20',
      },
    ],
  },
  {
    id: 'TK-2026-0103',
    subject: 'Yêu cầu xuất hóa đơn VAT gói đối tác tháng 12',
    requester: 'Đơn vị Hỗn hợp CoVie',
    role: 'SELLER',
    category: 'BILLING',
    priority: 'LOW',
    status: 'WAITING',
    assignee: 'Tài chính Đối soát',
    updatedAt: '15/12/2026 14:05',
    messages: [
      {
        sender: 'Đơn vị Hỗn hợp CoVie',
        body: 'Nhờ hỗ trợ kiểm tra thông tin MST trước khi xuất hóa đơn điện tử.',
        at: '15/12/2026 14:05',
      },
    ],
  },
];

export const INITIAL_DEMO_COUPONS: DemoCoupon[] = [
  {
    id: 'CPN-01',
    code: 'COVIE15K',
    name: 'Giảm 15.000₫ đơn thực phẩm khu dân cư',
    discountType: 'FIXED_VND',
    value: 15000,
    minOrderVnd: 120000,
    usageCount: 34,
    usageLimit: 200,
    status: 'ACTIVE',
    endsAt: '31/12/2026',
  },
  {
    id: 'CPN-02',
    code: 'DICHVU10',
    name: 'Ưu đãi 10% đặt lịch dịch vụ tận nơi lần đầu',
    discountType: 'PERCENT',
    value: 10,
    minOrderVnd: 150000,
    usageCount: 12,
    usageLimit: 100,
    status: 'PAUSED',
    endsAt: '15/01/2027',
  },
];

export const INITIAL_DEMO_BANNERS: DemoCampaignBanner[] = [
  {
    id: 'BN-01',
    title: 'Hero Bông Lúa — Nông sản & Dịch vụ tin cậy quanh bạn',
    slot: 'HERO_TOP',
    active: true,
    schedule: 'Luôn hiển thị (Warm Ivory)',
    clicks: 1240,
  },
  {
    id: 'BN-02',
    title: 'Bộ sưu tập: Nông sản sạch thu hoạch trong ngày',
    slot: 'HOME_COLLECTION',
    active: true,
    schedule: '01/12/2026 – 31/12/2026',
    clicks: 618,
  },
  {
    id: 'BN-03',
    title: 'Thông báo toàn sàn: Khung giờ giao nhanh nội khu',
    slot: 'SITE_NOTICE',
    active: false,
    schedule: 'Bản nháp (chưa bật công khai)',
    clicks: 0,
  },
];

export const INITIAL_DEMO_COMMISSIONS: DemoCommissionRule[] = [
  {
    id: 'COM-01',
    category: 'Thực phẩm & Nông sản tươi',
    ratePct: 3.5,
    serviceFeeVnd: 0,
    settlementCycle: 'T+3 ngày làm việc',
    status: 'DRAFT_POLICY',
  },
  {
    id: 'COM-02',
    category: 'Dịch vụ tại nhà / Đặt lịch',
    ratePct: 5.0,
    serviceFeeVnd: 2000,
    settlementCycle: 'T+3 ngày làm việc',
    status: 'DRAFT_POLICY',
  },
  {
    id: 'COM-03',
    category: 'Đồ thanh lý cư dân',
    ratePct: 0.0,
    serviceFeeVnd: 0,
    settlementCycle: 'Miễn phí sàn (dự thảo)',
    status: 'DRAFT_POLICY',
  },
];

export const INITIAL_DEMO_PAYOUTS: DemoPayoutItem[] = [
  {
    id: 'PO-2026-12-01',
    merchantName: 'Cửa hàng Chợ Xanh',
    period: '01/12 – 15/12/2026',
    grossVnd: 1755000,
    commissionVnd: 61425,
    netVnd: 1693575,
    status: 'PENDING_APPROVAL',
  },
  {
    id: 'PO-2026-12-02',
    merchantName: 'Đơn vị Hỗn hợp CoVie',
    period: '01/12 – 15/12/2026',
    grossVnd: 640000,
    commissionVnd: 22400,
    netVnd: 617600,
    status: 'SCHEDULED',
  },
];

export const INITIAL_DEMO_DISPUTES: DemoDisputeItem[] = [
  {
    id: 'DSP-001',
    orderCode: 'UI-ORD-1223',
    buyerName: 'Minh Buyer',
    merchantName: 'Cửa hàng Chợ Xanh',
    type: 'RETURN_REFUND',
    amountVnd: 320000,
    reason: 'Sản phẩm giao thiếu 1 phần phụ kiện kèm theo',
    status: 'OPEN',
    openedAt: '16/12/2026 15:20',
  },
  {
    id: 'DSP-002',
    orderCode: 'UI-ORD-1224',
    buyerName: 'Minh Buyer',
    merchantName: 'Cửa hàng Chợ Xanh',
    type: 'ORDER_DISPUTE',
    amountVnd: 280000,
    reason: 'Yêu cầu xác minh lại thời gian bảo hành dịch vụ',
    status: 'UNDER_REVIEW',
    openedAt: '16/12/2026 11:05',
  },
];
