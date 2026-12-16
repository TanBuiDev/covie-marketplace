'use client';

import React, { Suspense, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get('next') || '/';
  const safeNext = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/';
  const { refreshSession } = useStorefront();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorBoxRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const res = await clientApi('/auth/login', {
      method: 'POST',
      body: { email: email.trim(), password },
    });

    setSubmitting(false);

    if (!res.ok) {
      const msg = res.error || 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.';
      setError(msg);
      toast.error(msg);
      // Preserve email and move focus directly to the alert for keyboard & screen-reader users
      requestAnimationFrame(() => errorBoxRef.current?.focus());
      return;
    }

    await refreshSession();
    toast.success('Đăng nhập CoVie thành công!');
    router.push(safeNext);
    router.refresh();
  };

  return (
    <main id="main-content" className="mercur-container flex min-h-[68vh] items-center justify-center py-12">
      <div className="w-full max-w-[440px] rounded-[24px] border border-[#E5E7EB] bg-white p-8 shadow-[0_6px_28px_rgba(17,24,39,0.05)]">
        <div className="mb-6 text-center">
          <div className="mb-4 flex justify-center">
            <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex py-1">
              <BrandLogo variant="full" size="auth" decorative priority />
            </Link>
          </div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#111827]">
            Đăng nhập CoVie
          </h1>
          <p className="mt-1.5 text-[14px] text-[#6B7280]">
            Tiếp tục mua sắm, theo dõi đơn hàng và nhận báo giá từ các cửa hàng trong khu vực của bạn.
          </p>
        </div>

        {error && (
          <div
            ref={errorBoxRef}
            role="alert"
            tabIndex={-1}
            data-testid="login-error-alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-[13px] font-semibold text-[#111827]">
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
                aria-hidden="true"
              />
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                className="h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F8F9FB] pl-10 pr-4 text-[14px] text-[#111827] focus:border-[#047857] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-[13px] font-semibold text-[#111827]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
                aria-hidden="true"
              />
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu của bạn"
                className="h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F8F9FB] pl-10 pr-4 text-[14px] text-[#111827] focus:border-[#047857] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="login-submit-btn"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#111827] text-[14px] font-bold text-white transition-colors duration-150 hover:bg-[#1F2937] disabled:opacity-50"
          >
            <span>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-6 border-t border-[#F1F3F6] pt-5 text-center text-[13px] text-[#6B7280]">
          <p>
            Khi đăng nhập, bạn đồng ý với{' '}
            <Link href="/policies/terms" className="font-medium text-[#111827] underline underline-offset-2">
              Điều khoản sử dụng
            </Link>{' '}
            và{' '}
            <Link href="/policies/privacy" className="font-medium text-[#111827] underline underline-offset-2">
              Chính sách bảo mật
            </Link>
            .
          </p>
          <div className="mt-3">
            <Link href="/" className="font-semibold text-[#047857] hover:underline">
              ← Quay lại trang chủ
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mercur-container py-16 text-center text-[#6B7280]">Đang tải...</div>}>
      <LoginFormInner />
    </Suspense>
  );
}
