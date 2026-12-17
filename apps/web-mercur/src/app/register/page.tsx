'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';

export default function RegisterPage() {
  return (
    <main id="main-content" className="mercur-container flex min-h-[68vh] items-center justify-center py-12">
      <div className="w-full max-w-[460px] rounded-[24px] border border-[#DEDAD1] bg-white p-8 shadow-[0_6px_28px_rgba(37,40,36,0.06)]">
        <div className="mb-5 flex justify-center">
          <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex py-1">
            <BrandLogo variant="full" size="auth" decorative priority />
          </Link>
        </div>
        <h1 className="text-center text-[24px] font-semibold tracking-[-0.02em] text-[#252824]">
          Tạo tài khoản CoVie
        </h1>
        <p className="mt-2 text-center text-[14px] leading-relaxed text-[#555C54]">
          Tham gia Chợ Việt quanh bạn để mua sắm, đặt dịch vụ tận nơi và đăng nhu cầu nhận báo giá từ các cửa hàng đã xác minh.
        </p>

        {/* 3-Step Registration Flow matching CoVie Google Onboarding */}
        <ol
          aria-label="Các bước tạo tài khoản"
          className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[#FAF8F4] p-3 text-center"
        >
          <li className="flex flex-col items-center gap-1">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#047857] text-[12px] font-semibold text-white">
              1
            </span>
            <span className="text-[11px] font-semibold text-[#252824]">Xác thực Google</span>
          </li>
          <li className="flex flex-col items-center gap-1">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#DEDAD1] bg-white text-[12px] font-semibold text-[#555C54]">
              2
            </span>
            <span className="text-[11px] font-medium text-[#555C54]">Tạo mật khẩu</span>
          </li>
          <li className="flex flex-col items-center gap-1">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#DEDAD1] bg-white text-[12px] font-semibold text-[#555C54]">
              3
            </span>
            <span className="text-[11px] font-medium text-[#555C54]">Khám phá chợ</span>
          </li>
        </ol>

        <div className="mt-5 space-y-3">
          <GoogleAuthButton
            intent="LOGIN"
            label="Đăng ký bằng Google"
            variant="primary"
            testId="register-google-btn"
          />

          <Link
            href="/login"
            className="flex h-11 w-full items-center justify-center rounded-full border border-[#DEDAD1] bg-white text-[14px] font-semibold text-[#252824] transition-colors duration-150 hover:bg-[#FAF8F4]"
          >
            Đã có tài khoản? Đăng nhập ngay
          </Link>
        </div>

        <ul className="mt-6 space-y-2 border-t border-[#DEDAD1] pt-5 text-[12px] text-[#555C54]">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
            <span>Email Google đã xác thực giúp bảo vệ cộng đồng khỏi tài khoản ảo</span>
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
            <span>Minh bạch giá VND và đánh giá từ đơn hàng thật trong khu vực</span>
          </li>
        </ul>
      </div>
    </main>
  );
}
