'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  Bell,
  ClipboardList,
  Heart,
  HelpCircle,
  LogOut,
  MapPin,
  Megaphone,
  MessageCircle,
  Shield,
  Star,
  Store,
  User,
} from 'lucide-react';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

interface BuyerNavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  matchPrefix?: string;
}

const BUYER_NAV_ITEMS: BuyerNavItem[] = [
  { href: '/account', label: 'Hồ sơ & Tổng quan', icon: <User className="h-4 w-4" /> },
  { href: '/orders', label: 'Đơn hàng của tôi', icon: <ClipboardList className="h-4 w-4" />, matchPrefix: '/orders' },
  { href: '/account/favorites', label: 'Sản phẩm yêu thích', icon: <Heart className="h-4 w-4" />, matchPrefix: '/account/favorites' },
  { href:'/account/feed',label:'Mới từ cửa hàng',icon:<Store className="h-4 w-4"/>,matchPrefix:'/account/feed'},
  { href: '/account/following', label: 'Cửa hàng theo dõi', icon: <Store className="h-4 w-4" />, matchPrefix: '/account/following' },
  { href: '/me/addresses', label: 'Sổ địa chỉ', icon: <MapPin className="h-4 w-4" /> },
  { href: '/needs', label: 'Nhu cầu & Báo giá', icon: <Megaphone className="h-4 w-4" />, matchPrefix: '/needs' },
  { href: '/messages', label: 'Tin nhắn', icon: <MessageCircle className="h-4 w-4" /> },
  { href: '/me/notifications', label: 'Thông báo', icon: <Bell className="h-4 w-4" /> },
  { href: '/me/reputation', label: 'Uy tín & Đánh giá', icon: <Star className="h-4 w-4" /> },
  { href: '/me/security/sessions', label: 'Bảo mật & Phiên', icon: <Shield className="h-4 w-4" /> },
  { href: '/policies/returns', label: 'Chính sách & Hỗ trợ', icon: <HelpCircle className="h-4 w-4" /> },
];

/**
 * Storefront-native Buyer Account navigation layout inspired by Nimara `account`
 * & Mercur Storefront Warm Ivory aesthetics (zero Admin/Vendor shell chrome).
 */
export function BuyerAccountShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/account';
  const { user, isAdmin, myMerchants, isAuthLoading, logout } = useStorefront();

  if (isAuthLoading) {
    return (
      <main id="main-content" className="mercur-container py-12 text-center text-[14px] text-[#555C54]">
        Đang tải không gian tài khoản CoVie...
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center" data-testid="buyer-auth-required">
        <h1 className="text-[26px] font-bold text-[#252824]">Đăng nhập để tiếp tục</h1>
        <p className="mt-2 text-[14px] text-[#555C54]">
          Vui lòng đăng nhập tài khoản CoVie để xem hồ sơ, đơn hàng, sổ địa chỉ và thông báo của bạn.
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(pathname)}`}
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
        >
          <span>Đăng nhập ngay</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mercur-container py-8" data-testid="buyer-account-shell">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DEDAD1] pb-5">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.025em] text-[#252824] sm:text-[28px]">
            {title}
          </h1>
          {subtitle && <p className="mt-1 text-[14px] text-[#555C54]">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {myMerchants.length > 0 && (
            <Link
              href="/seller"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-4 text-[13px] font-semibold text-white hover:bg-[#065F46]"
            >
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>Kênh người bán</span>
            </Link>
          )}
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#252824] px-4 text-[13px] font-semibold text-white hover:bg-[#3A3F38]"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>Quản trị</span>
            </Link>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] hover:bg-[#FCEBE7] hover:text-[#942F28]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>

      {/* Mobile horizontal nav pills */}
      <nav
        aria-label="Điều hướng tài khoản người mua"
        className="mt-4 flex gap-2 overflow-x-auto pb-2 lg:hidden"
      >
        {BUYER_NAV_ITEMS.map((item) => {
          const active = item.matchPrefix
            ? pathname.startsWith(item.matchPrefix)
            : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                active
                  ? 'bg-[#047857] text-white'
                  : 'border border-[#DEDAD1] bg-white text-[#252824] hover:bg-[#FAF8F4]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Two-Column Storefront Account Layout */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-28 rounded-[20px] border border-[#DEDAD1] bg-white p-3">
            <div className="mb-3 flex items-center gap-3 rounded-xl bg-[#FAF8F4] px-3 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E6F3EB] text-[#047857]">
                <User className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-[#252824]">
                  {user.displayName || 'Thành viên CoVie'}
                </p>
                <p className="truncate text-[12px] text-[#555C54]">{user.email}</p>
              </div>
            </div>

            <nav aria-label="Menu tài khoản" className="space-y-1">
              {BUYER_NAV_ITEMS.map((item) => {
                const active = item.matchPrefix
                  ? pathname.startsWith(item.matchPrefix)
                  : pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#E6F3EB] text-[#047857]'
                        : 'text-[#555C54] hover:bg-[#FAF8F4] hover:text-[#252824]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <div className="min-w-0 lg:col-span-9">{children}</div>
      </div>
    </main>
  );
}
