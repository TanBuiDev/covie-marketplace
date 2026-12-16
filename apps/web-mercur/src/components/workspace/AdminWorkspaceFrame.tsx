'use client';

import React from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  FolderTree,
  LayoutDashboard,
  MapPin,
  ScrollText,
  ShieldAlert,
  Store,
  Users,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { WorkspaceNavItem, WorkspaceShell } from './WorkspaceShell';

export const ADMIN_NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/admin', label: 'Tổng quan', icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: '/admin/moderation', label: 'Kiểm duyệt', icon: <ShieldAlert className="h-4 w-4" /> },
  { href: '/admin/users', label: 'Người dùng', icon: <Users className="h-4 w-4" /> },
  { href: '/admin/merchants', label: 'Cửa hàng', icon: <Store className="h-4 w-4" /> },
  { href: '/admin/orders', label: 'Đơn hàng', icon: <ClipboardList className="h-4 w-4" /> },
  { href: '/admin/categories', label: 'Danh mục', icon: <FolderTree className="h-4 w-4" /> },
  { href: '/admin/locations', label: 'Địa bàn', icon: <MapPin className="h-4 w-4" /> },
  { href: '/admin/audit', label: 'Nhật ký hệ thống', icon: <ScrollText className="h-4 w-4" /> },
];

export function AdminWorkspaceFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, isAdmin, isAuthLoading } = useStorefront();

  if (isAuthLoading) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center text-[14px] text-[#475569]">
        Đang kiểm tra quyền Quản trị...
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center">
        <div className="mb-4 flex justify-center">
          <BrandLogo variant="full" size="md" priority />
        </div>
        <h1 className="mt-2 text-[24px] font-bold text-[#0F172A]">Đăng nhập Quản trị CoVie</h1>
        <Link
          href="/login?next=/admin"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
        >
          Đăng nhập
        </Link>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center" data-testid="admin-forbidden">
        <ShieldAlert className="mx-auto h-12 w-12 text-[#B91C1C]" aria-hidden="true" />
        <h1 className="mt-3 text-[24px] font-bold text-[#0F172A]">
          Không có quyền truy cập khu vực Quản trị (403)
        </h1>
        <p className="mx-auto mt-1 max-w-md text-[14px] text-[#475569]">
          Tài khoản {user.email} không có vai trò ADMIN. Vui lòng quay lại khu vực mua sắm hoặc Kênh người bán.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white"
        >
          Về trang chủ CoVie
        </Link>
      </main>
    );
  }

  return (
    <WorkspaceShell
      roleLabel="Quản trị viên"
      roleTone="admin"
      homeHref="/admin"
      title={title}
      subtitle={subtitle}
      navItems={ADMIN_NAV_ITEMS}
    >
      {children}
    </WorkspaceShell>
  );
}
