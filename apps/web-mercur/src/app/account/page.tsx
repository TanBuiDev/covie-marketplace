'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  LogOut,
  MapPin,
  Plus,
  Shield,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { COVIE_AREA_PRESETS } from '@/lib/covie-areas';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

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
  userAgent?: string;
  createdAt?: string;
  current?: boolean;
}

export default function AccountPage() {
  const { user, isAdmin, myMerchants, isAuthLoading, logout, refreshSession } = useStorefront();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [sessions, setSessions] = useState<SecuritySession[]>([]);

  // Address creation form state
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Nhà riêng');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressText, setAddressText] = useState('');
  const [areaPresetId, setAreaPresetId] = useState('vinhomes-grand-park');
  const [savingAddr, setSavingAddr] = useState(false);

  const loadAccountData = useCallback(async () => {
    const [addrRes, sessRes] = await Promise.all([
      clientApi<SavedAddress[]>('/me/addresses'),
      clientApi<SecuritySession[] | { items?: SecuritySession[] }>('/me/security/sessions'),
    ]);
    if (addrRes.ok && Array.isArray(addrRes.data)) {
      setAddresses(addrRes.data);
    }
    if (sessRes.ok && sessRes.data) {
      setSessions(Array.isArray(sessRes.data) ? sessRes.data : sessRes.data.items || []);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      clientApi<SavedAddress[]>('/me/addresses'),
      clientApi<SecuritySession[] | { items?: SecuritySession[] }>('/me/security/sessions'),
    ]).then(([addrRes, sessRes]) => {
      if (!active) return;
      if (addrRes.ok && Array.isArray(addrRes.data)) setAddresses(addrRes.data);
      if (sessRes.ok && sessRes.data) {
        setSessions(Array.isArray(sessRes.data) ? sessRes.data : sessRes.data.items || []);
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressText.trim()) {
      toast.error('Vui lòng nhập địa chỉ chi tiết.');
      return;
    }
    setSavingAddr(true);
    const preset = COVIE_AREA_PRESETS.find((p) => p.id === areaPresetId) || COVIE_AREA_PRESETS[0];
    const res = await clientApi<SavedAddress>('/me/addresses', {
      method: 'POST',
      body: {
        label: addrLabel.trim() || 'Địa chỉ',
        recipientName: recipientName.trim() || user?.displayName || 'Người nhận',
        phone: phone.trim() || '0909000111',
        addressText: addressText.trim(),
        latitude: preset.lat,
        longitude: preset.lng,
        pinSource: 'USER_ADJUSTED',
        note: '',
        defaultAddress: addresses.length === 0,
      },
    });
    setSavingAddr(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể lưu địa chỉ mới.');
      return;
    }
    toast.success('Đã thêm địa chỉ mới');
    setAddressText('');
    setShowAddAddress(false);
    await loadAccountData();
    await refreshSession();
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await clientApi(`/me/addresses/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể xóa địa chỉ này.');
      return;
    }
    toast.success('Đã xóa địa chỉ');
    await loadAccountData();
  };

  const handleRevokeOtherSessions = async () => {
    const res = await clientApi('/me/security/sessions/revoke-others', { method: 'POST' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể đăng xuất các thiết bị khác.');
      return;
    }
    toast.success('Đã đăng xuất tất cả thiết bị khác');
    await loadAccountData();
  };

  if (isAuthLoading) {
    return (
      <main id="main-content" className="mercur-container py-12 text-center text-[14px] text-[#475569]">
        Đang tải thông tin tài khoản...
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center">
        <h1 className="text-[26px] font-bold text-[#0F172A]">Bạn chưa đăng nhập</h1>
        <Link
          href="/login?next=/account"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
        >
          <span>Đăng nhập ngay</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mercur-container py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold tracking-[-0.025em] text-[#0F172A]">
          Tài khoản của tôi
        </h1>
        <button
          type="button"
          onClick={logout}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#E2E8F0] px-4 text-[13px] font-semibold text-[#0F172A] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Đăng xuất</span>
        </button>
      </div>

      {/* Role Workspace Shortcuts */}
      {(myMerchants.length > 0 || isAdmin) && (
        <div className="mt-6 flex flex-wrap gap-3">
          {myMerchants.length > 0 && (
            <Link
              href="/seller"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-5 text-[14px] font-semibold text-white hover:bg-[#065F46]"
            >
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>Mở Kênh người bán ({myMerchants.length} cửa hàng)</span>
            </Link>
          )}
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0F172A] px-5 text-[14px] font-semibold text-white hover:bg-[#1E293B]"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>Mở Bảng điều khiển Quản trị</span>
            </Link>
          )}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Profile Card */}
        <section className="rounded-[22px] border border-[#E2E8F0] bg-white p-6 lg:col-span-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
              <User className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[18px] font-bold text-[#0F172A]">
                {user.displayName || 'Thành viên CoVie'}
              </h2>
              <p className="text-[13px] text-[#475569]">{user.email}</p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 text-[13px]">
            <Link
              href="/orders"
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 font-semibold text-[#0F172A] hover:border-[#6EE7B7] hover:bg-[#ECFDF5]"
            >
              Đơn hàng của tôi →
            </Link>
            <Link
              href="/needs"
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 font-semibold text-[#0F172A] hover:border-[#6EE7B7] hover:bg-[#ECFDF5]"
            >
              Nhu cầu &amp; Báo giá →
            </Link>
          </div>

          {/* Security Sessions */}
          <div className="mt-6 border-t border-[#F1F5F9] pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-[#0F172A]">
                Phiên đăng nhập ({sessions.length})
              </h3>
              {sessions.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleRevokeOtherSessions()}
                  className="text-[12px] font-semibold text-[#B91C1C] hover:underline"
                >
                  Đăng xuất thiết bị khác
                </button>
              )}
            </div>
            <ul className="mt-2.5 space-y-2 text-[12px] text-[#475569]">
              {sessions.slice(0, 3).map((s) => (
                <li key={s.id} className="rounded-lg bg-[#F8FAFC] px-3 py-2">
                  <span className="font-medium text-[#0F172A]">
                    {s.current ? 'Thiết bị hiện tại' : 'Phiên hoạt động'}
                  </span>
                  {s.createdAt && ` · ${new Date(s.createdAt).toLocaleDateString('vi-VN')}`}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Address Book CRUD (Stackzero address-01 inspired + CoVie /me/addresses contract) */}
        <section
          id="addresses"
          className="scroll-mt-32 rounded-[22px] border border-[#E2E8F0] bg-white p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#0F172A]">
              <MapPin className="h-5 w-5 text-[#059669]" aria-hidden="true" />
              <span>Sổ địa chỉ giao nhận ({addresses.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowAddAddress((v) => !v)}
              data-testid="toggle-add-address-btn"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-4 text-[13px] font-semibold text-white hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{showAddAddress ? 'Đóng biểu mẫu' : 'Thêm địa chỉ'}</span>
            </button>
          </div>

          {showAddAddress && (
            <form
              onSubmit={handleCreateAddress}
              data-testid="add-address-form"
              className="mt-4 space-y-3 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/40 p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  placeholder="Nhãn (VD: Nhà riêng, Văn phòng)"
                  aria-label="Nhãn địa chỉ"
                  className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[14px]"
                />
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Tên người nhận"
                  aria-label="Tên người nhận"
                  className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[14px]"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Số điện thoại liên hệ"
                  aria-label="Số điện thoại"
                  className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[14px]"
                />
                <select
                  value={areaPresetId}
                  onChange={(e) => setAreaPresetId(e.target.value)}
                  aria-label="Khu vực tọa độ"
                  className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[14px]"
                >
                  {COVIE_AREA_PRESETS.filter((p) => p.inCoverage).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="Số nhà, tòa nhà, đường, phường/xã..."
                aria-label="Địa chỉ chi tiết"
                className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-[14px]"
              />
              <button
                type="submit"
                disabled={savingAddr}
                className="inline-flex h-10 items-center rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
              >
                {savingAddr ? 'Đang lưu...' : 'Lưu địa chỉ'}
              </button>
            </form>
          )}

          {addresses.length === 0 ? (
            <p className="mt-4 rounded-xl bg-[#F8FAFC] p-5 text-[14px] text-[#475569]">
              Chưa có địa chỉ nào được lưu. Thêm địa chỉ để tính phí giao hàng và đặt dịch vụ nhanh hơn.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {addresses.map((a) => (
                <li
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-bold text-[#0F172A]">
                        {a.label || 'Địa chỉ đã lưu'}
                      </span>
                      {a.defaultAddress && (
                        <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-[#475569]">{a.addressText}</p>
                    {(a.recipientName || a.phone) && (
                      <p className="mt-0.5 text-[12px] text-[#64748B]">
                        {[a.recipientName, a.phone].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAddress(a.id)}
                    aria-label={`Xóa địa chỉ ${a.label || ''}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
