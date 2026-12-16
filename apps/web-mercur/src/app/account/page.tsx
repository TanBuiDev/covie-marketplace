'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardList, LogOut, MapPin, Megaphone, ShoppingBag, User } from 'lucide-react';
import { clientApi } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

interface UserAddress {
  id: string;
  label?: string;
  recipientName?: string;
  phone?: string;
  addressText?: string;
}

export default function AccountPage() {
  const { user, isAuthLoading, logout } = useStorefront();
  const [addresses, setAddresses] = useState<UserAddress[]>([]);

  useEffect(() => {
    if (!user) return;
    clientApi<UserAddress[]>('/me/addresses').then((res) => {
      if (res.ok && Array.isArray(res.data)) {
        setAddresses(res.data);
      }
    });
  }, [user]);

  if (isAuthLoading) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center text-[#6B7280]">
        Đang tải thông tin tài khoản...
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center">
        <h1 className="text-[26px] font-extrabold text-[#111827]">Tài khoản CoVie</h1>
        <p className="mt-2 text-[14px] text-[#6B7280]">Vui lòng đăng nhập để quản lý hồ sơ và địa chỉ.</p>
        <Link
          href="/login?next=/account"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#111827] px-7 text-[14px] font-semibold text-white"
        >
          Đăng nhập ngay
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mercur-container py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#4F46E5]">
            <User className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-[26px] font-extrabold tracking-[-0.025em] text-[#111827]">
              {user.displayName || user.email}
            </h1>
            <p className="text-[14px] text-[#6B7280]">{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-5 text-[13px] font-semibold text-[#111827] hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-4 w-4" />
          <span>Đăng xuất</span>
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link
          href="/orders"
          className="flex items-center gap-3 rounded-2xl bg-[#F3F4F8] p-5 transition-colors hover:bg-[#ECEFF5]"
        >
          <ClipboardList className="h-6 w-6 text-[#4F46E5]" />
          <div>
            <div className="text-[15px] font-bold text-[#111827]">Đơn hàng</div>
            <div className="text-[12px] text-[#6B7280]">Theo dõi trạng thái giao nhận</div>
          </div>
        </Link>
        <Link
          href="/cart"
          className="flex items-center gap-3 rounded-2xl bg-[#F3F4F8] p-5 transition-colors hover:bg-[#ECEFF5]"
        >
          <ShoppingBag className="h-6 w-6 text-[#4F46E5]" />
          <div>
            <div className="text-[15px] font-bold text-[#111827]">Giỏ hàng</div>
            <div className="text-[12px] text-[#6B7280]">Quản lý sản phẩm đang chọn</div>
          </div>
        </Link>
        <Link
          href="/needs"
          className="flex items-center gap-3 rounded-2xl bg-[#F3F4F8] p-5 transition-colors hover:bg-[#ECEFF5]"
        >
          <Megaphone className="h-6 w-6 text-[#4F46E5]" />
          <div>
            <div className="text-[15px] font-bold text-[#111827]">Nhu cầu tìm mua</div>
            <div className="text-[12px] text-[#6B7280]">Xem báo giá từ cửa hàng gần bạn</div>
          </div>
        </Link>
      </div>

      <section id="addresses" className="mt-8 scroll-mt-40 rounded-[22px] border border-[#E5E7EB] bg-white p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#111827]">
          <MapPin className="h-5 w-5 text-[#4F46E5]" />
          <span>Địa chỉ giao nhận đã lưu ({addresses.length})</span>
        </h2>
        {addresses.length === 0 ? (
          <p className="mt-3 text-[14px] text-[#6B7280]">Chưa có địa chỉ giao hàng nào được lưu.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {addresses.map((a) => (
              <div key={a.id} className="rounded-xl bg-[#F8F9FB] p-4">
                <div className="text-[14px] font-bold text-[#111827]">
                  {a.label || a.recipientName || 'Địa chỉ mặc định'}
                </div>
                <div className="mt-1 text-[13px] text-[#4B5563]">{a.addressText}</div>
                {a.phone && <div className="mt-0.5 text-[12px] text-[#6B7280]">{a.phone}</div>}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
