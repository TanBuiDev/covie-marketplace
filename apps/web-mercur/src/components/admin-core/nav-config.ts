import type { ComponentType } from 'react';
import {
  IconLayoutDashboard,
  IconChartBar,
  IconShoppingCart,
  IconPackage,
  IconMessageQuestion,
  IconSpeakerphone,
  IconReceipt,
  IconScale,
  IconBuildingStore,
  IconMapPin2,
  IconUsers,
  IconShieldCheck,
  IconCategory,
  IconMapPin,
  IconLifebuoy,
  IconLayout,
  IconUserShield,
  IconSettings,
  IconFileText,
  IconActivityHeartbeat,
} from '@tabler/icons-react';

/** Ported structure from OrbynAdmin src/config/nav.ts (MIT), unified registry for CoVie Admin */
export interface AdminNavChild {
  title: string;
  url: string;
  keywords?: string[];
}

export interface AdminNavItem {
  title: string;
  url?: string;
  icon?: ComponentType<{ className?: string }>;
  badge?: string;
  keywords?: string[];
  items?: AdminNavChild[];
}

export interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: 'Tổng quan & Phân tích',
    items: [
      {
        title: 'Bảng điều khiển',
        url: '/admin',
        icon: IconLayoutDashboard,
        keywords: ['dashboard', 'overview', 'tong quan', 'a01'],
      },
      {
        title: 'Báo cáo & Thống kê',
        url: '/admin/reports',
        icon: IconChartBar,
        keywords: ['reports', 'analytics', 'gmv', 'bao cao', 'a02', 'a07'],
      },
    ],
  },
  {
    label: 'Thương mại & Giao dịch',
    items: [
      {
        title: 'Đơn hàng',
        url: '/admin/orders',
        icon: IconShoppingCart,
        keywords: ['orders', 'don hang', 'giao dich', 'lich su', 'b01'],
      },
      {
        title: 'Tin đăng & Sản phẩm',
        url: '/admin/listings',
        icon: IconPackage,
        keywords: ['listings', 'catalog', 'products', 'dich vu', 'thanh ly', 'c01'],
      },
      {
        title: 'Nhu cầu tìm mua',
        url: '/admin/needs',
        icon: IconMessageQuestion,
        keywords: ['needs', 'nhu cau', 'bao gia', 'f01'],
      },
      {
        title: 'Thanh toán & Hóa đơn',
        url: '/admin/billing',
        icon: IconReceipt,
        keywords: ['billing', 'invoices', 'hoa don', 'doi soat', 'g01', 'g07'],
      },
      {
        title: 'Chính sách 0% & Đối chiếu',
        url: '/admin/marketplace-finance',
        icon: IconScale,
        badge: '0%',
        keywords: ['commission', 'payout', 'refund', 'dispute', 'hoa hong', 'tranh chap', 'b08', 'g03'],
      },
    ],
  },
  {
    label: 'Đối tác & Người dùng',
    items: [
      {
        title: 'Cửa hàng đối tác',
        url: '/admin/merchants',
        icon: IconBuildingStore,
        keywords: ['merchants', 'sellers', 'doi tac', 'nguoi ban', 'd01'],
      },
      {
        title: 'Điểm bán & Chi nhánh',
        url: '/admin/shops',
        icon: IconMapPin2,
        keywords: ['shops', 'chi nhanh', 'diem ban', 'd05'],
      },
      {
        title: 'Người dùng',
        url: '/admin/users',
        icon: IconUsers,
        keywords: ['users', 'customers', 'khach hang', 'tai khoan', 'e01'],
      },
    ],
  },
  {
    label: 'Kiểm duyệt & Vận hành',
    items: [
      {
        title: 'Kiểm duyệt & An toàn',
        url: '/admin/moderation',
        icon: IconShieldCheck,
        keywords: ['moderation', 'kiem duyet', 'vi pham', 'bao cao', 'i01'],
      },
      {
        title: 'Chăm sóc khách hàng',
        url: '/admin/support',
        icon: IconLifebuoy,
        keywords: ['support', 'tickets', 'cskh', 'khieu nai', 'faq', 'k01'],
      },
      {
        title: 'Quảng cáo tài trợ',
        url: '/admin/ads',
        icon: IconSpeakerphone,
        keywords: ['ads', 'quang cao', 'chien dich', 'h01'],
      },
      {
        title: 'Nội dung & Khuyến mãi',
        url: '/admin/storefront-cms',
        icon: IconLayout,
        keywords: ['cms', 'banner', 'coupon', 'voucher', 'seo', 'storefront', 'h02', 'l01'],
      },
      {
        title: 'Danh mục & Thuộc tính',
        url: '/admin/categories',
        icon: IconCategory,
        keywords: ['categories', 'danh muc', 'thuoc tinh', 'c07', 'c08'],
      },
      {
        title: 'Địa bàn & Khu vực',
        url: '/admin/zones',
        icon: IconMapPin,
        keywords: ['zones', 'locations', 'dia ban', 'khu vuc', 'van chuyen', 'j01'],
      },
    ],
  },
  {
    label: 'Hệ thống & Bảo mật',
    items: [
      {
        title: 'Nhân sự & Phân quyền',
        url: '/admin/access',
        icon: IconUserShield,
        keywords: ['rbac', 'roles', 'permissions', 'phan quyen', 'nhan su', 'm01'],
      },
      {
        title: 'Cài đặt & Bảo trì',
        url: '/admin/settings',
        icon: IconSettings,
        keywords: ['settings', 'cai dat', 'feature flags', 'bao tri', 'n01', 'n05'],
      },
      {
        title: 'Trạng thái hệ thống',
        url: '/admin/system-health',
        icon: IconActivityHeartbeat,
        keywords: ['health', 'status', 'integrations', 'trang thai', 'tich hop', 'n07', 'n09'],
      },
      {
        title: 'Nhật ký kiểm toán',
        url: '/admin/audit',
        icon: IconFileText,
        keywords: ['audit', 'log', 'nhat ky', 'kiem toan', 'n08'],
      },
    ],
  },
];

export const ADMIN_SEGMENT_LABELS: Record<string, string> = {
  admin: 'Quản trị',
  moderation: 'Kiểm duyệt',
  users: 'Người dùng',
  merchants: 'Cửa hàng đối tác',
  shops: 'Điểm bán & Chi nhánh',
  orders: 'Đơn hàng',
  categories: 'Danh mục & Thuộc tính',
  locations: 'Địa bàn & Khu vực',
  zones: 'Địa bàn & Khu vực',
  listings: 'Tin đăng & Sản phẩm',
  needs: 'Nhu cầu tìm mua',
  ads: 'Quảng cáo tài trợ',
  billing: 'Thanh toán & Hóa đơn',
  'marketplace-finance': 'Chính sách 0% & Đối chiếu',
  support: 'Chăm sóc khách hàng',
  'storefront-cms': 'Nội dung & Khuyến mãi',
  access: 'Nhân sự & Phân quyền',
  'system-health': 'Trạng thái hệ thống',
  reports: 'Báo cáo & Thống kê',
  settings: 'Cài đặt & Bảo trì',
  audit: 'Nhật ký kiểm toán',
  history: 'Lịch sử đơn hàng',
};
