'use client';

import * as React from 'react';
import { CalendarDays,MessageCircle } from 'lucide-react';
import {
  BellAlert,
  Buildings,
  ChartBar,
  CogSixTooth,
  CreditCard,
  House,
  MapPin,
  ReceiptPercent,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Tools,
  Users,
} from '@medusajs/icons';
import type { MerchantCapabilityCode } from './route-permissions';

export interface SellerNavChild {
  label: string;
  to: string;
  keywords?: string[];
  required?: MerchantCapabilityCode | MerchantCapabilityCode[];
}

export interface SellerNavItemConfig {
  id: string;
  label: string;
  to: string;
  icon: React.ReactNode;
  keywords?: string[];
  required?: MerchantCapabilityCode | MerchantCapabilityCode[];
  items?: SellerNavChild[];
}

export interface SellerNavGroupConfig {
  id: string;
  label: string;
  items: SellerNavItemConfig[];
}

/**
 * Complete CoVie Seller Center navigation registry (Phases 02–03) replacing
 * Mercur's Vite virtual module with static permission-filtered routes.
 */
export const SELLER_PRIMARY_ITEMS: SellerNavItemConfig[] = [
  {
    id: 'overview',
    label: 'Tổng quan',
    to: '/seller',
    icon: <House />,
    keywords: ['tong quan', 'dashboard', 'home', 'kpi', 'doanh thu'],
    required: 'VIEW_MERCHANT',
  },
  {
    id: 'analytics',
    label: 'Phân tích vận hành',
    to: '/seller/analytics',
    icon: <ChartBar />,
    keywords: ['phan tich', 'bao cao', 'analytics', 'gmv', 'csv'],
    required: 'VIEW_MERCHANT',
  },
  {
    id: 'orders',
    label: 'Đơn hàng',
    to: '/seller/orders',
    icon: <ShoppingCart />,
    keywords: ['don hang', 'orders', 'xu ly', 'giao hang', 'fulfillment'],
    required: 'VIEW_ORDERS',
  },
  {
    id:'calendar',label:'Lịch dịch vụ',to:'/seller/calendar',icon:<CalendarDays size={17}/>,required:'VIEW_ORDERS',keywords:['lich hen','phan cong','dich vu']
  },
  {
    id: 'messages',
    label: 'Tin nhắn',
    to: '/seller/messages',
    icon: <MessageCircle size={16} />,
    required: 'PROCESS_ORDERS',
  },
  {
    id: 'support',
    label: 'Khiếu nại đơn hàng',
    to: '/seller/support',
    icon: <Tools />,
    keywords: ['khieu nai', 'ho tro', 'support', 'dispute', 'doi tra', 'hoan tien'],
    required: 'VIEW_ORDERS',
  },
  {
    id: 'needs',
    label: 'Nhu cầu & Báo giá',
    to: '/seller/needs',
    icon: <Sparkles />,
    keywords: ['nhu cau', 'bao gia', 'needs', 'quotes', 'khach tim mua'],
    required: 'VIEW_NEEDS',
  },
  {
    id: 'catalog',
    label: 'Sản phẩm & Dịch vụ',
    to: '/seller/catalog',
    icon: <Tag />,
    keywords: ['san pham', 'dich vu', 'thanh ly', 'catalog', 'products', 'tin dang'],
    required: 'VIEW_MERCHANT',
  },
  {
    id: 'inventory',
    label: 'Tồn kho',
    to: '/seller/inventory',
    icon: <Buildings />,
    keywords: ['ton kho', 'inventory', 'stock', 'chi nhanh', 'so luong'],
    required: 'MANAGE_LOCATION_OFFER',
  },
];

export const SELLER_NAV_GROUPS: SellerNavGroupConfig[] = [
  {
    id: 'growth',
    label: 'Khuyến mãi & Tăng trưởng',
    items: [
      {
        id: 'promotions',
        label: 'Khuyến mãi',
        to: '/seller/promotions',
        icon: <ReceiptPercent />,
        keywords: ['khuyen mai', 'promotions', 'nhap', 'voucher', 'giam gia'],
        required: 'MANAGE_CATALOG_STRUCTURE',
      },
      {
        id: 'ads',
        label: 'Quảng cáo tài trợ',
        to: '/seller/ads',
        icon: <Sparkles />,
        keywords: ['quang cao', 'ads', 'tai tro', 'chien dich', 'ctr'],
        required: 'MANAGE_CATALOG_STRUCTURE',
      },
      {
        id: 'reputation',
        label: 'Uy tín & Đánh giá',
        to: '/seller/reputation',
        icon: <Star />,
        keywords: ['uy tin', 'danh gia', 'reviews', 'reputation', 'diem'],
        required: 'VIEW_MERCHANT',
      },
    ],
  },
  {
    id: 'operations',
    label: 'Vận hành cửa hàng',
    items: [
      {
        id: 'locations',
        label: 'Chi nhánh & Giao hàng',
        to: '/seller/locations',
        icon: <MapPin />,
        keywords: ['chi nhanh', 'locations', 'giao hang', 'phi ship', 'gio mo cua', 'lien he'],
        required: 'MANAGE_LOCATIONS',
      },
      {
        id: 'billing',
        label: 'Gói thuê bao',
        to: '/seller/billing',
        icon: <CreditCard />,
        keywords: ['goi dich vu', 'thue bao', 'billing', 'hoa don', 'voucher'],
        required: 'EDIT_PROFILE',
      },
      {
        id: 'notices',
        label: 'Thông báo & Kiểm duyệt',
        to: '/seller/notices',
        icon: <BellAlert />,
        keywords: ['thong bao', 'notices', 'kiem duyet', 'moderation', 'canh bao'],
        required: 'VIEW_MERCHANT',
      },
      {
        id: 'team',
        label: 'Nhân sự cửa hàng',
        to: '/seller/team',
        icon: <Users />,
        keywords: ['nhan su', 'thanh vien', 'team', 'members', 'phan quyen'],
        required: 'MANAGE_MEMBERS',
      },
    ],
  },
];

export const SELLER_SETTINGS_ITEM: SellerNavItemConfig | null = {
  id: 'settings',
  label: 'Cài đặt cửa hàng',
  to: '/seller/settings',
  icon: <CogSixTooth />,
  keywords: ['cai dat', 'settings', 'ho so', 'cua hang', 'profile'],
  required: 'EDIT_PROFILE',
};

export const SELLER_SEGMENT_LABELS: Record<string, string> = {
  seller: 'Kênh người bán',
  analytics: 'Phân tích vận hành',
  orders: 'Đơn hàng', calendar:'Lịch dịch vụ',
  support: 'Khiếu nại đơn hàng',
  needs: 'Nhu cầu & Báo giá',
  catalog: 'Sản phẩm & Dịch vụ',
  new: 'Tạo mới',
  inventory: 'Tồn kho',
  promotions: 'Khuyến mãi',
  ads: 'Quảng cáo tài trợ',
  locations: 'Chi nhánh & Giao hàng',
  billing: 'Gói thuê bao',
  return: 'Kết quả thanh toán',
  reputation: 'Uy tín & Đánh giá',
  notices: 'Thông báo & Kiểm duyệt',
  team: 'Nhân sự cửa hàng',
  settings: 'Cài đặt cửa hàng',
};

/** Strips Vietnamese diacritics for accent-insensitive command search */
export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}
