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
export type AdminGroupCode = 'SYSTEM_ADMIN' | 'MODERATION' | 'FINANCE' | 'SUPPORT';

export const ALL_ADMIN_GROUPS: AdminGroupCode[] = [
  'SYSTEM_ADMIN',
  'MODERATION',
  'FINANCE',
  'SUPPORT',
];

export interface AdminNavChild {
  title: string;
  url: string;
  keywords?: string[];
  allowedGroups: AdminGroupCode[];
}

export interface AdminNavItem {
  title: string;
  url?: string;
  icon?: ComponentType<{ className?: string }>;
  badge?: string;
  keywords?: string[];
  allowedGroups: AdminGroupCode[];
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
        allowedGroups: ALL_ADMIN_GROUPS,
        keywords: ['dashboard', 'overview', 'tong quan', 'a01'],
      },
      {
        title: 'Báo cáo & Thống kê',
        url: '/admin/reports',
        icon: IconChartBar,
        allowedGroups: ['SYSTEM_ADMIN', 'FINANCE', 'SUPPORT'],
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
        allowedGroups: ALL_ADMIN_GROUPS,
        keywords: ['orders', 'don hang', 'giao dich', 'lich su', 'b01'],
      },
      {
        title: 'Tin đăng & Sản phẩm',
        url: '/admin/listings',
        icon: IconPackage,
        allowedGroups: ['SYSTEM_ADMIN', 'MODERATION'],
        keywords: ['listings', 'catalog', 'products', 'dich vu', 'thanh ly', 'c01'],
      },
      {
        title: 'Nhu cầu tìm mua',
        url: '/admin/needs',
        icon: IconMessageQuestion,
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['needs', 'nhu cau', 'bao gia', 'f01'],
      },
      {
        title: 'Thanh toán & Hóa đơn',
        url: '/admin/billing',
        icon: IconReceipt,
        allowedGroups: ['SYSTEM_ADMIN', 'FINANCE'],
        keywords: ['billing', 'invoices', 'hoa don', 'doi soat', 'g01', 'g07'],
      },
      {
        title: 'Chính sách 0% & Đối chiếu',
        url: '/admin/marketplace-finance',
        icon: IconScale,
        badge: '0%',
        allowedGroups: ['SYSTEM_ADMIN', 'FINANCE'],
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
        allowedGroups: ALL_ADMIN_GROUPS,
        keywords: ['merchants', 'sellers', 'doi tac', 'nguoi ban', 'd01'],
      },
      {
        title: 'Điểm bán & Chi nhánh',
        url: '/admin/shops',
        icon: IconMapPin2,
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['shops', 'chi nhanh', 'diem ban', 'd05'],
      },
      {
        title: 'Người dùng',
        url: '/admin/users',
        icon: IconUsers,
        allowedGroups: ALL_ADMIN_GROUPS,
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
        allowedGroups: ['SYSTEM_ADMIN', 'MODERATION'],
        keywords: ['moderation', 'kiem duyet', 'vi pham', 'bao cao', 'i01'],
      },
      {
        title: 'Chăm sóc khách hàng',
        url: '/admin/support',
        icon: IconLifebuoy,
        allowedGroups: ['SYSTEM_ADMIN', 'SUPPORT'],
        keywords: ['support', 'tickets', 'cskh', 'khieu nai', 'faq', 'k01'],
      },
      {
        title: 'Quảng cáo tài trợ',
        url: '/admin/ads',
        icon: IconSpeakerphone,
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['ads', 'quang cao', 'chien dich', 'h01'],
      },
      {
        title: 'Nội dung & Khuyến mãi',
        url: '/admin/storefront-cms',
        icon: IconLayout,
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['cms', 'banner', 'coupon', 'voucher', 'seo', 'storefront', 'h02', 'l01'],
      },
      {
        title: 'Danh mục & Thuộc tính',
        url: '/admin/categories',
        icon: IconCategory,
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['categories', 'danh muc', 'thuoc tinh', 'c07', 'c08'],
      },
      {
        title: 'Địa bàn & Khu vực',
        url: '/admin/zones',
        icon: IconMapPin,
        allowedGroups: ['SYSTEM_ADMIN'],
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
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['rbac', 'roles', 'permissions', 'phan quyen', 'nhan su', 'm01'],
      },
      {
        title: 'Cài đặt & Bảo trì',
        url: '/admin/settings',
        icon: IconSettings,
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['settings', 'cai dat', 'feature flags', 'bao tri', 'n01', 'n05'],
      },
      {
        title: 'Trạng thái hệ thống',
        url: '/admin/system-health',
        icon: IconActivityHeartbeat,
        allowedGroups: ['SYSTEM_ADMIN'],
        keywords: ['health', 'status', 'integrations', 'trang thai', 'tich hop', 'n07', 'n09'],
      },
      {
        title: 'Nhật ký kiểm toán',
        url: '/admin/audit',
        icon: IconFileText,
        allowedGroups: ALL_ADMIN_GROUPS,
        keywords: ['audit', 'log', 'nhat ky', 'kiem toan', 'n08'],
      },
    ],
  },
];

/** Route-prefix RBAC rules aligned 1:1 with backend AdminAccessPolicy (POL-05, AD-09). */
const ADMIN_ROUTE_RULES: Array<{ prefix: string; allowedGroups: AdminGroupCode[] }> = [
  { prefix: '/admin/reports', allowedGroups: ['SYSTEM_ADMIN', 'FINANCE', 'SUPPORT'] },
  { prefix: '/admin/orders', allowedGroups: ALL_ADMIN_GROUPS },
  { prefix: '/admin/listings', allowedGroups: ['SYSTEM_ADMIN', 'MODERATION'] },
  { prefix: '/admin/needs', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/billing', allowedGroups: ['SYSTEM_ADMIN', 'FINANCE'] },
  { prefix: '/admin/marketplace-finance', allowedGroups: ['SYSTEM_ADMIN', 'FINANCE'] },
  { prefix: '/admin/merchants', allowedGroups: ALL_ADMIN_GROUPS },
  { prefix: '/admin/shops', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/users', allowedGroups: ALL_ADMIN_GROUPS },
  { prefix: '/admin/moderation', allowedGroups: ['SYSTEM_ADMIN', 'MODERATION'] },
  { prefix: '/admin/support', allowedGroups: ['SYSTEM_ADMIN', 'SUPPORT'] },
  { prefix: '/admin/ads', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/storefront-cms', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/categories', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/zones', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/locations', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/access', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/settings', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/system-health', allowedGroups: ['SYSTEM_ADMIN'] },
  { prefix: '/admin/audit', allowedGroups: ALL_ADMIN_GROUPS },
];

export function hasAnyAdminGroup(
  userGroups: string[],
  allowedGroups: AdminGroupCode[]
): boolean {
  if (!userGroups || userGroups.length === 0) return false;
  if (userGroups.includes('SYSTEM_ADMIN')) return true;
  return allowedGroups.some((g) => userGroups.includes(g));
}

export function filterAdminNavGroups(userGroups: string[]): AdminNavGroup[] {
  return ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => hasAnyAdminGroup(userGroups, item.allowedGroups))
      .map((item) =>
        item.items
          ? {
              ...item,
              items: item.items.filter((sub) => hasAnyAdminGroup(userGroups, sub.allowedGroups)),
            }
          : item
      ),
  })).filter((group) => group.items.length > 0);
}

export function canAccessAdminPath(pathname: string, userGroups: string[]): boolean {
  if (!userGroups || userGroups.length === 0) return false;
  if (userGroups.includes('SYSTEM_ADMIN')) return true;
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  if (clean === '/admin') return true;
  const matched = ADMIN_ROUTE_RULES.find(
    (rule) => clean === rule.prefix || clean.startsWith(`${rule.prefix}/`)
  );
  if (!matched) return false;
  return hasAnyAdminGroup(userGroups, matched.allowedGroups);
}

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
