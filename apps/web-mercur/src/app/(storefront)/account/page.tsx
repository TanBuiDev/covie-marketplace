'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Heart,
  MapPin,
  Megaphone,
  Save,
  Shield,
  Store,
} from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';

interface SavedAddress {
  id: string;
  label?: string;
  recipientName?: string;
  phone?: string;
  addressText?: string;
  defaultAddress?: boolean;
}

interface SecuritySession {
  id: string;
  current?: boolean;
}

export default function AccountPage() {
  const { user, refreshSession } = useStorefront();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [addressesCount, setAddressesCount] = useState<number | null>(null);
  const [sessionsCount, setSessionsCount] = useState<number | null>(null);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [favoritesCount, setFavoritesCount] = useState<number | null>(null);
  const [followsCount, setFollowsCount] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();

    Promise.all([
      clientApi<{ displayName?: string; phone?: string | null }>('/me', { signal: controller.signal }),
      clientApi<SavedAddress[]>('/me/addresses', { signal: controller.signal }),
      clientApi<SecuritySession[] | { items?: SecuritySession[] }>('/me/security/sessions', {
        signal: controller.signal,
      }),
      clientApi<{ items?: Array<{ read?: boolean;readAt?: string | null }>; unreadCount?: number }>(
        '/me/notifications?limit=20',
        { signal: controller.signal }
      ),
      clientApi<{ totalElements?: number }>('/me/favorites/items?page=0&size=1', {
        signal: controller.signal,
      }),
      clientApi<{ totalElements?: number }>('/me/follows/merchants?page=0&size=1', {
        signal: controller.signal,
      }),
    ]).then(([meRes, addrRes, sessRes, notifRes, favRes, followRes]) => {
      if (!active) return;
      if (meRes.ok && meRes.data) {
        setDisplayName(meRes.data.displayName || user.displayName || '');
        setPhone(meRes.data.phone || '');
      }
      if (addrRes.ok && Array.isArray(addrRes.data)) setAddressesCount(addrRes.data.length);
      if (sessRes.ok && sessRes.data) {
        const list = Array.isArray(sessRes.data) ? sessRes.data : sessRes.data.items || [];
        setSessionsCount(list.length);
      }
      if (notifRes.ok && notifRes.data) {
        if (typeof notifRes.data.unreadCount === 'number') {
          setUnreadCount(notifRes.data.unreadCount);
        } else {
          const items = notifRes.data.items || [];
          setUnreadCount(items.filter((n) => !n.read&&!n.readAt).length);
        }
      }
      if (favRes.ok && typeof favRes.data?.totalElements === 'number') {
        setFavoritesCount(favRes.data.totalElements);
      }
      if (followRes.ok && typeof followRes.data?.totalElements === 'number') {
        setFollowsCount(followRes.data.totalElements);
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error('Tên hiển thị không được để trống.');
      return;
    }
    setSavingProfile(true);
    const res = await clientApi('/me', {
      method: 'PATCH',
      body: {
        displayName: displayName.trim(),
        phone: phone.trim() || null,
      },
    });
    setSavingProfile(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể cập nhật hồ sơ lúc này.');
      return;
    }
    toast.success('Đã cập nhật thông tin hồ sơ tài khoản.');
    await refreshSession();
  };

  return (
    <BuyerAccountShell
      title="Tài khoản của tôi"
      subtitle="Quản lý thông tin cá nhân, đơn hàng, sổ địa chỉ và các phiên đăng nhập trên CoVie."
    >
      <div className="space-y-6" data-testid="buyer-account-overview">
        {/* Quick Navigation Summary Cards (BUI-01) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/orders"
            className="rounded-2xl border border-[#DEDAD1] bg-white p-4 transition-colors hover:border-[#86C9A5] hover:bg-[#FAF8F4]"
          >
            <ClipboardList className="h-5 w-5 text-[#047857]" aria-hidden="true" />
            <p className="mt-2.5 text-[14px] font-bold text-[#252824]">Đơn hàng</p>
            <p className="mt-0.5 text-[12px] text-[#555C54]">Theo dõi, xác nhận &amp; khiếu nại</p>
          </Link>

          <Link
            href="/me/addresses"
            id="addresses"
            className="rounded-2xl border border-[#DEDAD1] bg-white p-4 transition-colors hover:border-[#86C9A5] hover:bg-[#FAF8F4]"
          >
            <MapPin className="h-5 w-5 text-[#047857]" aria-hidden="true" />
            <p className="mt-2.5 text-[14px] font-bold text-[#252824]">
              Sổ địa chỉ {addressesCount != null ? `(${addressesCount})` : ''}
            </p>
            <p className="mt-0.5 text-[12px] text-[#555C54]">Địa chỉ giao nhận &amp; mặc định</p>
          </Link>

          <Link
            href="/me/notifications"
            className="rounded-2xl border border-[#DEDAD1] bg-white p-4 transition-colors hover:border-[#86C9A5] hover:bg-[#FAF8F4]"
          >
            <Bell className="h-5 w-5 text-[#047857]" aria-hidden="true" />
            <p className="mt-2.5 text-[14px] font-bold text-[#252824]">
              Thông báo {unreadCount != null && unreadCount > 0 ? `(${unreadCount} mới)` : ''}
            </p>
            <p className="mt-0.5 text-[12px] text-[#555C54]">Cập nhật đơn hàng &amp; báo giá</p>
          </Link>

          <Link
            href="/needs"
            className="rounded-2xl border border-[#DEDAD1] bg-white p-4 transition-colors hover:border-[#86C9A5] hover:bg-[#FAF8F4]"
          >
            <Megaphone className="h-5 w-5 text-[#047857]" aria-hidden="true" />
            <p className="mt-2.5 text-[14px] font-bold text-[#252824]">Nhu cầu &amp; Báo giá</p>
            <p className="mt-0.5 text-[12px] text-[#555C54]">Đăng nhu cầu tìm mua quanh bạn</p>
          </Link>
        </div>

        {/* Profile Edit Form (BUI-02) */}
        <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DEDAD1] pb-4">
            <div>
              <h2 className="text-[17px] font-bold text-[#252824]">Thông tin hồ sơ cá nhân</h2>
              <p className="mt-0.5 text-[13px] text-[#555C54]">
                Cập nhật tên hiển thị và số điện thoại liên hệ cho các đơn giao nhận nội khu.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#047857]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Đã xác thực email
            </span>
          </div>

          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            data-testid="buyer-profile-form"
            className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div>
              <label htmlFor="buyer-email" className="mb-1 block text-[13px] font-semibold text-[#252824]">
                Email đăng nhập
              </label>
              <input
                id="buyer-email"
                type="email"
                value={user?.email || ''}
                disabled
                className="h-10 w-full rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] px-3 text-[14px] text-[#555C54]"
              />
            </div>

            <div>
              <label htmlFor="buyer-display-name" className="mb-1 block text-[13px] font-semibold text-[#252824]">
                Tên hiển thị *
              </label>
              <input
                id="buyer-display-name"
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[14px] text-[#252824] focus:border-[#047857] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="buyer-phone" className="mb-1 block text-[13px] font-semibold text-[#252824]">
                Số điện thoại liên hệ
              </label>
              <input
                id="buyer-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="VD: 0909 123 456"
                className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[14px] text-[#252824] focus:border-[#047857] focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingProfile}
                data-testid="buyer-profile-save-btn"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{savingProfile ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Security & Honest Feature Posture Row (BUI-14, BUI-15, BUI-18, BUI-19) */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className="rounded-[20px] border border-[#DEDAD1] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#252824]">
                <Shield className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                <span>Bảo mật &amp; Phiên hoạt động</span>
              </h3>
              <Link
                href="/me/security/sessions"
                className="text-[12px] font-semibold text-[#047857] hover:underline"
              >
                Quản lý →
              </Link>
            </div>
            <p className="mt-2 text-[13px] text-[#555C54]">
              Hiện có <strong className="text-[#252824]">{sessionsCount ?? '—'}</strong> phiên đăng nhập
              đang hoạt động. Bạn có thể đăng xuất từ xa các thiết bị khác bất kỳ lúc nào.
            </p>
          </section>

          <section className="rounded-[20px] border border-[#DEDAD1] bg-white p-5">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#252824]">
              <Heart className="h-4 w-4 text-[#C62828]" aria-hidden="true" />
              <span>Yêu thích &amp; Cửa hàng đang theo dõi</span>
            </h3>
            <p className="mt-2 text-[13px] text-[#555C54]">
              Bạn đang lưu <strong className="text-[#252824]">{favoritesCount ?? '—'}</strong> mặt hàng yêu thích và theo dõi{' '}
              <strong className="text-[#252824]">{followsCount ?? '—'}</strong> cửa hàng trên CoVie.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-[12px]">
              <Link
                href="/account/favorites"
                className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
              >
                <Heart className="h-3.5 w-3.5" aria-hidden="true" /> Xem danh sách yêu thích →
              </Link>
              <Link
                href="/account/following"
                className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" /> Cửa hàng theo dõi →
              </Link>
              <Link
                href="/partner"
                className="inline-flex items-center gap-1 font-semibold text-[#252824] hover:underline"
              >
                Đăng ký mở cửa hàng
              </Link>
            </div>
          </section>
        </div>
      </div>
    </BuyerAccountShell>
  );
}
