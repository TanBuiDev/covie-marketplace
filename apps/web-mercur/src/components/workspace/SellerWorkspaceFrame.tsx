'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Boxes,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Megaphone,
  Package,
  Store,
  Tag,
} from 'lucide-react';
import { CovieMerchantSummary } from '@/lib/covie-api';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { WorkspaceNavItem, WorkspaceShell } from './WorkspaceShell';

export const SELLER_NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/seller', label: 'Tổng quan', icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: '/seller/orders', label: 'Đơn hàng', icon: <ClipboardList className="h-4 w-4" /> },
  { href: '/seller/support', label: 'Khiếu nại đơn hàng', icon: <LifeBuoy className="h-4 w-4" /> },
  { href: '/seller/needs', label: 'Nhu cầu & Báo giá', icon: <Megaphone className="h-4 w-4" /> },
  { href: '/seller/catalog', label: 'Sản phẩm & Dịch vụ', icon: <Package className="h-4 w-4" /> },
  { href: '/seller/promotions', label: 'Khuyến mãi (Nháp)', icon: <Tag className="h-4 w-4" /> },
  { href: '/seller/inventory', label: 'Tồn kho', icon: <Boxes className="h-4 w-4" /> },
  { href: '/seller/locations', label: 'Chi nhánh', icon: <MapPin className="h-4 w-4" /> },
  { href: '/seller/billing', label: 'Gói dịch vụ', icon: <CreditCard className="h-4 w-4" /> },
];

interface SellerWorkspaceFrameProps {
  title: string;
  subtitle?: string;
  children: (merchant: CovieMerchantSummary) => React.ReactNode;
}

export function SellerWorkspaceFrame({
  title,
  subtitle,
  children,
}: SellerWorkspaceFrameProps) {
  const { user, myMerchants, isAuthLoading } = useStorefront();
  const [selectedMerchantId, setSelectedMerchantId] = useState<string>('');

  const activeMerchant =
    myMerchants.find((m) => m.id === selectedMerchantId) || myMerchants[0] || null;

  if (isAuthLoading) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center text-[14px] text-[#555C54]">
        Đang xác thực quyền Kênh người bán...
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center">
        <div className="mb-4 flex justify-center">
          <BrandLogo variant="full" size="md" priority />
        </div>
        <h1 className="mt-2 text-[24px] font-bold text-[#252824]">Đăng nhập Kênh người bán</h1>
        <p className="mt-1 text-[14px] text-[#555C54]">
          Vui lòng đăng nhập tài khoản đối tác để quản lý đơn hàng, tồn kho và báo giá nhu cầu.
        </p>
        <Link
          href="/login?next=/seller"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
        >
          Đăng nhập ngay
        </Link>
      </main>
    );
  }

  if (!activeMerchant) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center">
        <Store className="mx-auto h-12 w-12 text-[#555C54]" aria-hidden="true" />
        <h1 className="mt-3 text-[24px] font-bold text-[#252824]">
          Tài khoản chưa liên kết cửa hàng
        </h1>
        <p className="mx-auto mt-1 max-w-md text-[14px] text-[#555C54]">
          Tài khoản {user.email} hiện chưa sở hữu hoặc được phân quyền quản lý cửa hàng nào trên CoVie.
        </p>
        <Link
          href="/partner"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
        >
          Tìm hiểu mở gian hàng trên CoVie
        </Link>
      </main>
    );
  }

  return (
    <WorkspaceShell
      roleLabel="Kênh người bán"
      roleTone="seller"
      homeHref="/seller"
      title={title}
      subtitle={subtitle}
      navItems={SELLER_NAV_ITEMS}
      headerExtra={
        myMerchants.length > 1 ? (
          <select
            aria-label="Chọn cửa hàng quản lý"
            value={activeMerchant.id}
            onChange={(e) => setSelectedMerchantId(e.target.value)}
            className="h-10 rounded-xl border border-[#797F75] bg-white px-3 text-[13px] font-semibold text-[#252824]"
          >
            {myMerchants.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#86C9A5] bg-[#E6F3EB] px-3.5 text-[13px] font-semibold text-[#047857]">
            <Store className="h-4 w-4" aria-hidden="true" />
            <span>{activeMerchant.name}</span>
          </span>
        )
      }
    >
      {children(activeMerchant)}
    </WorkspaceShell>
  );
}
