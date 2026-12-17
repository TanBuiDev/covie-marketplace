'use client';

import React, { Suspense, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { GoogleAuthButton, useGoogleAuthConfigured } from '@/components/auth/GoogleAuthButton';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get('next') || '/';
  const safeNext = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/';
  const oauthError = searchParams.get('error');
  const { refreshSession } = useStorefront();
  const { status: googleStatus } = useGoogleAuthConfigured();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    oauthError === 'google_auth_failed'
      ? 'Xác thực Google chưa hoàn tất hoặc đã bị hủy. Vui lòng thử lại.'
      : null
  );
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
      <div className="w-full max-w-[440px] rounded-[24px] border border-[#DEDAD1] bg-white p-8 shadow-[0_6px_28px_rgba(37,40,36,0.06)]">
        <div className="mb-6 text-center">
          <div className="mb-4 flex justify-center">
            <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex py-1">
              <BrandLogo variant="full" size="auth" decorative priority />
            </Link>
          </div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#252824]">
            Đăng nhập CoVie
          </h1>
          <p className="mt-1.5 text-[14px] text-[#555C54]">
            Tiếp tục mua sắm, theo dõi đơn hàng và nhận báo giá từ các cửa hàng trong khu vực của bạn.
          </p>
        </div>

        {error && (
          <div
            ref={errorBoxRef}
            role="alert"
            tabIndex={-1}
            data-testid="login-error-alert"
            className="mb-4 rounded-xl border border-[#ECC6BD] bg-[#FCEBE7] px-4 py-3 text-[13px] font-medium text-[#942F28]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-[13px] font-semibold text-[#252824]">
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#555C54]"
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
                className="h-11 w-full rounded-xl border border-[#797F75] bg-white pl-10 pr-4 text-[14px] text-[#252824] placeholder-[#555C54] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/25"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="password" className="block text-[13px] font-semibold text-[#252824]">
                Mật khẩu
              </label>
              {googleStatus === 'configured' ? (
                <a
                  href="/api/v1/auth/google/start?intent=PASSWORD_RESET"
                  className="text-[12px] font-semibold text-[#065F46] hover:underline"
                >
                  Quên mật khẩu?
                </a>
              ) : (
                <Link
                  href="/reset-password"
                  className="text-[12px] font-semibold text-[#065F46] hover:underline"
                >
                  Quên mật khẩu?
                </Link>
              )}
            </div>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#555C54]"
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
                className="h-11 w-full rounded-xl border border-[#797F75] bg-white pl-10 pr-4 text-[14px] text-[#252824] placeholder-[#555C54] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/25"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="login-submit-btn"
            className="covie-btn-primary flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#047857] text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B] disabled:bg-[#EBE9E3] disabled:text-[#62685F]"
          >
            <span>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#DEDAD1]" />
          <span className="text-[12px] font-medium text-[#555C54]">hoặc</span>
          <div className="h-px flex-1 bg-[#DEDAD1]" />
        </div>

        <GoogleAuthButton intent="LOGIN" label="Tiếp tục với Google" testId="login-google-btn" />

        <p className="mt-5 text-center text-[13px] text-[#555C54]">
          Chưa có tài khoản?{' '}
          <Link
            href="/register"
            data-testid="login-register-link"
            className="font-semibold text-[#065F46] hover:underline"
          >
            Đăng ký tài khoản mới
          </Link>
        </p>

        <div className="mt-5 border-t border-[#DEDAD1] pt-5 text-center text-[13px] text-[#555C54]">
          <p>
            Khi đăng nhập, bạn đồng ý với{' '}
            <Link href="/policies/terms" className="font-medium text-[#252824] underline underline-offset-2 hover:text-[#047857]">
              Điều khoản sử dụng
            </Link>{' '}
            và{' '}
            <Link href="/policies/privacy" className="font-medium text-[#252824] underline underline-offset-2 hover:text-[#047857]">
              Chính sách bảo mật
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mercur-container py-16 text-center text-[#555C54]">Đang tải...</div>}>
      <LoginFormInner />
    </Suspense>
  );
}
