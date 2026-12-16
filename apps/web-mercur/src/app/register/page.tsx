'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';

export default function RegisterPage() {
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/v1/auth/google/status', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d: { enabled?: boolean }) => setGoogleEnabled(Boolean(d?.enabled)))
      .catch(() => setGoogleEnabled(false));
  }, []);

  return (
    <main id="main-content" className="mercur-container py-12">
      <div className="mx-auto max-w-md rounded-[24px] border border-[#E2E8F0] bg-white p-8 shadow-sm">
        <div className="mb-6 flex justify-center">
          <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex py-1">
            <BrandLogo variant="full" size="auth" decorative priority />
          </Link>
        </div>
        <h1 className="text-center text-[24px] font-bold tracking-[-0.02em] text-[#0F172A]">
          Tạo tài khoản CoVie
        </h1>
        <p className="mt-2 text-center text-[14px] leading-relaxed text-[#475569]">
          Tham gia Chợ Việt quanh bạn để mua sắm, đặt dịch vụ tận nơi và đăng nhu cầu nhận báo giá từ các cửa hàng đã xác minh.
        </p>

        <div className="mt-6 space-y-3">
          {googleEnabled ? (
            <a
              href="/api/v1/auth/google/start"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#047857] text-[14px] font-semibold text-white transition-colors hover:bg-[#065F46]"
            >
              <span>Tiếp tục với Google</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : (
            <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-[13px] leading-relaxed text-[#047857]">
              Đăng ký trực tiếp bằng Google đang tạm tắt trên môi trường kiểm thử cục bộ. Bạn có thể đăng nhập ngay bằng tài khoản đã cấp để trải nghiệm đầy đủ Buyer, Seller và Admin.
            </div>
          )}

          <Link
            href="/login"
            className="flex h-11 w-full items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[14px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            Đã có tài khoản? Đăng nhập ngay
          </Link>
        </div>

        <ul className="mt-6 space-y-2 border-t border-[#F1F5F9] pt-5 text-[12px] text-[#475569]">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
            <span>Xác thực an toàn, quản lý địa chỉ giao nhận linh hoạt</span>
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
            <span>Minh bạch giá VND và đánh giá từ đơn hàng thật</span>
          </li>
        </ul>
      </div>
    </main>
  );
}
