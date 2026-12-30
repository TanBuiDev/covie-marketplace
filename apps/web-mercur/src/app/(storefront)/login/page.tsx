'use client';

import React, { Suspense, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { broadcastAuthEvent } from '@/lib/auth/client-refresh';
import { safeReturnTo } from '@/lib/auth/return-to';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { GoogleAuthButton, useGoogleAuthConfigured } from '@/components/auth/GoogleAuthButton';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { useCredentialFormReady } from '@/components/auth/useCredentialFormReady';

function LoginFormInner() {
  const ready = useCredentialFormReady();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnToRaw = searchParams.get('returnTo') ?? searchParams.get('next');
  const safeNext = safeReturnTo(returnToRaw);
  const oauthError = searchParams.get('error');
  const { refreshSession } = useStorefront();
  const { status: googleStatus } = useGoogleAuthConfigured();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    oauthError === 'google_auth_failed'
      ? 'Xác thực Google chưa hoàn tất hoặc đã bị hủy. Vui lòng thử lại.'
      : null
  );
  const errorBoxRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || submitting) return;
    setError(null);
    setSubmitting(true);

    const res = await clientApi('/auth/login', {
      method: 'POST',
      body: { email: email.trim(), password, rememberMe },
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

    broadcastAuthEvent('login');
    await refreshSession();
    toast.success('Đăng nhập CoVie thành công!');
    router.push(safeNext);
    router.refresh();
  };

  return (
    <main id="main-content" className="mercur-container flex min-h-[64vh] items-center justify-center py-8">
      <div className="w-full max-w-[420px] rounded-[24px] border border-[#DEDAD1] bg-white p-7 shadow-[0_6px_28px_rgba(37,40,36,0.06)]">
        <div className="mb-5 text-center">
          <div className="mb-3 flex justify-center">
            <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex py-1">
              <BrandLogo variant="full" size="auth" decorative priority />
            </Link>
          </div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#252824]">
            Đăng nhập
          </h1>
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

        <GoogleAuthButton
          intent="LOGIN"
          rememberMe={rememberMe}
          returnTo={safeNext}
          variant="secondary"
          label="Tiếp tục với Google"
          testId="login-google-btn"
        />

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#DEDAD1]" />
          <span className="text-[12px] font-medium text-[#555C54]">hoặc</span>
          <div className="h-px flex-1 bg-[#DEDAD1]" />
        </div>

        <form method="post" onSubmit={handleSubmit} className="space-y-3.5">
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
                disabled={!ready}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                className="h-11 w-full rounded-xl border border-[#DEDAD1] bg-white pl-10 pr-4 text-[14px] text-[#252824] placeholder-[#555C54] transition-colors hover:border-[#B9B4A9] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-[13px] font-semibold text-[#252824]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#555C54]"
                aria-hidden="true"
              />
              <input
                id="password"
                name="password"
                disabled={!ready}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu của bạn"
                className="h-11 w-full rounded-xl border border-[#DEDAD1] bg-white pl-10 pr-4 text-[14px] text-[#252824] placeholder-[#555C54] transition-colors hover:border-[#B9B4A9] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label
              htmlFor="login-remember-me"
              className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#252824] select-none"
            >
              <input
                id="login-remember-me"
                name="rememberMe"
                disabled={!ready}
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                data-testid="login-remember-me"
                className="h-4 w-4 rounded border-[#B9B4A9] text-[#047857] focus:ring-[#047857]"
              />
              <span>Ghi nhớ đăng nhập</span>
            </label>

            {googleStatus === 'configured' ? (
              <a
                href={`/api/v1/auth/google/start?intent=PASSWORD_RESET&rememberMe=${rememberMe ? 'true' : 'false'}&returnTo=${encodeURIComponent(safeNext)}`}
                data-testid="login-forgot-password"
                className="text-[12px] font-semibold text-[#065F46] hover:underline"
              >
                Quên mật khẩu?
              </a>
            ) : (
              <Link
                href="/reset-password"
                data-testid="login-forgot-password"
                className="text-[12px] font-semibold text-[#065F46] hover:underline"
              >
                Quên mật khẩu?
              </Link>
            )}
          </div>

          <button
            type="submit"
            disabled={!ready || submitting}
            data-testid="login-submit-btn"
            className="covie-btn-primary mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#047857] text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B] disabled:bg-[#EBE9E3] disabled:text-[#62685F]"
          >
            <span>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
        <noscript><p role="status">Vui lòng bật JavaScript để sử dụng biểu mẫu này.</p></noscript>

        <p className="mt-5 text-center text-[12px] text-[#555C54]">
          Khi tiếp tục, bạn đồng ý với{' '}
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
