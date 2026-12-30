'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyRound, LogOut, Shield, Smartphone } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';

interface SecuritySession {
  id: string;
  userAgent?: string;
  ipAddress?: string;
  createdAt?: string;
  lastSeenAt?: string;
  current?: boolean;
}

export default function BuyerSecuritySessionsPage() {
  const { user } = useStorefront();
  const [sessions, setSessions] = useState<SecuritySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    clientApi<SecuritySession[] | { items?: SecuritySession[] }>('/me/security/sessions', {
      signal: controller.signal,
    }).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setSessions(Array.isArray(res.data) ? res.data : res.data.items || []);
      }
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, refreshTick]);

  const revokeOne = async (sessionId: string) => {
    setBusyId(sessionId);
    const res = await clientApi(`/me/security/sessions/${sessionId}`, { method: 'DELETE' });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể thu hồi phiên này.');
      return;
    }
    toast.success('Đã thu hồi phiên đăng nhập.');
    setRefreshTick((t) => t + 1);
  };

  const revokeOthers = async () => {
    setBusyId('all');
    const res = await clientApi('/me/security/sessions/revoke-others', { method: 'POST' });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể đăng xuất các thiết bị khác.');
      return;
    }
    toast.success('Đã đăng xuất tất cả thiết bị khác.');
    setRefreshTick((t) => t + 1);
  };

  return (
    <BuyerAccountShell
      title="Bảo mật & Phiên đăng nhập"
      subtitle="Kiểm soát các thiết bị đang truy cập tài khoản và thiết lập mật khẩu đăng nhập an toàn."
      actions={
        sessions.length > 1 ? (
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void revokeOthers()}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#ECC6BD] bg-[#FCEBE7] px-4 text-[13px] font-semibold text-[#942F28] hover:bg-[#F5D6CE] disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Đăng xuất tất cả thiết bị khác</span>
          </button>
        ) : null
      }
    >
      <div className="space-y-5" data-testid="buyer-security-page">
        <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#252824]">
            <Smartphone className="h-4 w-4 text-[#047857]" aria-hidden="true" />
            <span>Phiên đăng nhập đang hoạt động ({sessions.length})</span>
          </h2>

          {loading ? (
            <p className="mt-4 text-[14px] text-[#555C54]">Đang tải danh sách phiên...</p>
          ) : sessions.length === 0 ? (
            <p className="mt-4 text-[14px] text-[#555C54]">Không tìm thấy phiên nào.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[#DEDAD1]">
              {sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-bold text-[#252824]">
                        {s.current ? 'Thiết bị hiện tại' : 'Phiên hoạt động khác'}
                      </span>
                      {s.current && (
                        <span className="rounded-full bg-[#E6F3EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                          Đang dùng
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-[#555C54]">
                      {s.userAgent || 'Trình duyệt web CoVie'}
                      {s.createdAt ? ` · Đăng nhập: ${new Date(s.createdAt).toLocaleString('vi-VN')}` : ''}
                    </p>
                  </div>
                  {!s.current && (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => void revokeOne(s.id)}
                      className="rounded-full border border-[#ECC6BD] px-3 py-1.5 text-[12px] font-semibold text-[#942F28] hover:bg-[#FCEBE7]"
                    >
                      Thu hồi
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[22px] border border-[#DEDAD1] bg-[#FAF8F4] p-6">
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#252824]">
            <Shield className="h-4 w-4 text-[#047857]" aria-hidden="true" />
            <span>Mật khẩu &amp; Quyền riêng tư tài khoản (BUI-18)</span>
          </h3>
          <p className="mt-2 text-[13px] text-[#555C54]">
            Phiên đăng nhập sử dụng cookie HttpOnly kèm bảo vệ CSRF. Để đảm bảo đối soát đơn hàng và
            hồ sơ khiếu nại, yêu cầu xóa vĩnh viễn tài khoản không thực hiện tự động trên giao diện —
            vui lòng liên hệ bộ phận CSKH hoặc xem{' '}
            <Link href="/policies/privacy" className="font-semibold text-[#047857] hover:underline">
              Chính sách bảo mật
            </Link>
            .
          </p>
          <div className="mt-4">
            <Link
              href="/reset-password"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#DEDAD1] bg-white px-4 text-[13px] font-semibold text-[#252824] hover:bg-[#E6F3EB] hover:text-[#047857]"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Đặt lại / Khôi phục mật khẩu</span>
            </Link>
          </div>
        </section>
      </div>
    </BuyerAccountShell>
  );
}
