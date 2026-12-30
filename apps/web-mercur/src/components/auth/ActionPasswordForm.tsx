'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, AlertCircle } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { broadcastAuthEvent } from '@/lib/auth/client-refresh';
import { safeReturnTo } from '@/lib/auth/return-to';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { GoogleAuthButton, type GoogleAuthIntent } from './GoogleAuthButton';
import { useCredentialFormReady } from './useCredentialFormReady';

interface OnboardingTicketStatus {
  valid: boolean;
  purpose?: string | null;
  emailMasked?: string | null;
  expiresAt?: string | null;
  rememberMe?: boolean;
  returnTo?: string | null;
}

interface ActionPasswordFormProps {
  endpoint: '/auth/onboarding/set-password' | '/auth/password/reset-with-google';
  badge: string;
  title: string;
  subtitle: string;
  submitLabel: string;
  successToast: string;
  restartIntent: GoogleAuthIntent;
  restartHint: string;
}

export function ActionPasswordForm({
  endpoint,
  badge,
  title,
  subtitle,
  submitLabel,
  successToast,
  restartIntent,
  restartHint,
}: ActionPasswordFormProps) {
  const ready = useCredentialFormReady();
  const router = useRouter();
  const { refreshSession } = useStorefront();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketStatus, setTicketStatus] = useState<OnboardingTicketStatus | null>(null);
  const errorBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth/onboarding/status', {
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then((res) => (res.ok ? (res.json() as Promise<OnboardingTicketStatus>) : null))
      .then((data) => {
        if (active && data) setTicketStatus(data);
      })
      .catch(() => {
        // non-fatal status probe
      });
    return () => {
      active = false;
    };
  }, []);

  const hasConfirm = confirmPassword.length > 0;
  const isMatch = hasConfirm && password.length > 0 && confirmPassword === password;
  const isMismatch = hasConfirm && confirmPassword !== password;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || submitting) return;
    setError(null);

    if (password.length < 10) {
      setError('Mật khẩu cần tối thiểu 10 ký tự.');
      requestAnimationFrame(() => errorBoxRef.current?.focus());
      return;
    }
    if (confirmPassword !== password) {
      setError('Mật khẩu xác nhận không khớp.');
      requestAnimationFrame(() => errorBoxRef.current?.focus());
      return;
    }

    setSubmitting(true);
    const res = await clientApi<{ returnTo?: string | null }>(endpoint, {
      method: 'POST',
      body: { password },
    });
    setSubmitting(false);

    if (!res.ok) {
      const msg =
        res.error ||
        'Phiên xác thực đã hết hạn hoặc mật khẩu chưa hợp lệ. Vui lòng xác thực Google lại.';
      setError(msg);
      toast.error(msg);
      requestAnimationFrame(() => errorBoxRef.current?.focus());
      return;
    }

    const nextPath = safeReturnTo(res.data?.returnTo ?? ticketStatus?.returnTo);
    broadcastAuthEvent('login');
    await refreshSession();
    toast.success(successToast);
    router.push(nextPath);
    router.refresh();
  };

  return (
    <main id="main-content" className="mercur-container flex min-h-[68vh] items-center justify-center py-12">
      <div className="w-full max-w-[460px] rounded-[24px] border border-[#DEDAD1] bg-white p-8 shadow-[0_6px_28px_rgba(37,40,36,0.06)]">
        <div className="mb-6 text-center">
          <div className="mb-4 flex justify-center">
            <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex py-1">
              <BrandLogo variant="full" size="auth" decorative priority />
            </Link>
          </div>
          <span className="mb-2 inline-flex rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#065F46]">
            {badge}
          </span>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#252824]">{title}</h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#555C54]">{subtitle}</p>
          {ticketStatus?.valid && ticketStatus.emailMasked && (
            <p className="mt-2 inline-flex rounded-full bg-[#FAF8F4] px-3 py-1 text-[12px] font-medium text-[#252824]">
              Email xác thực: {ticketStatus.emailMasked}
              {ticketStatus.rememberMe ? ' · Ghi nhớ 30 ngày' : ''}
            </p>
          )}
          {ticketStatus && !ticketStatus.valid && (
            <p
              role="status"
              data-testid="action-ticket-missing"
              className="mt-3 rounded-xl border border-[#E5C99B] bg-[#FDF6E9] px-3.5 py-2 text-[12px] font-medium text-[#7A4F0B]"
            >
              Chưa phát hiện phiên xác thực Google hợp lệ hoặc phiên đã hết hạn. Vui lòng xác thực Google bên dưới để nhận liên kết mới.
            </p>
          )}
        </div>

        {error && (
          <div
            ref={errorBoxRef}
            role="alert"
            tabIndex={-1}
            className="mb-4 rounded-xl border border-[#ECC6BD] bg-[#FCEBE7] px-4 py-3 text-[13px] font-medium text-[#942F28]"
          >
            {error}
          </div>
        )}

        <form method="post" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-[13px] font-semibold text-[#252824]">
              Mật khẩu mới
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#555C54]"
                aria-hidden="true"
              />
              <input
                id="new-password"
                name="password"
                disabled={!ready}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 10 ký tự"
                className="h-11 w-full rounded-xl border border-[#797F75] bg-white pl-10 pr-11 text-[14px] text-[#252824] placeholder-[#555C54] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#555C54] hover:text-[#252824]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-[12px] text-[#555C54]">
              Dùng ít nhất 10 ký tự, kết hợp chữ, số và ký tự đặc biệt để bảo vệ tài khoản.
            </p>
          </div>

          <div>
            <label htmlFor="confirm-password" className="mb-1.5 block text-[13px] font-semibold text-[#252824]">
              Xác nhận mật khẩu mới
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#555C54]"
                aria-hidden="true"
              />
              <input
                id="confirm-password"
                name="confirmPassword"
                disabled={!ready}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className={`h-11 w-full rounded-xl border bg-white pl-10 pr-4 text-[14px] text-[#252824] placeholder-[#555C54] focus:outline-none focus:ring-2 ${
                  isMismatch
                    ? 'border-[#942F28] focus:border-[#942F28] focus:ring-[#942F28]/20'
                    : 'border-[#797F75] focus:border-[#047857] focus:ring-[#047857]/25'
                }`}
              />
            </div>
            {hasConfirm && (
              <p
                role="status"
                className={`mt-1.5 flex items-center gap-1.5 text-[12px] font-medium ${
                  isMatch ? 'text-[#065F46]' : 'text-[#942F28]'
                }`}
              >
                {isMatch ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mật khẩu xác nhận khớp</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mật khẩu xác nhận chưa khớp</span>
                  </>
                )}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!ready || submitting}
            className="covie-btn-primary flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#047857] text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B] disabled:bg-[#EBE9E3] disabled:text-[#62685F]"
          >
            <span>{submitting ? 'Đang lưu...' : submitLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
        <noscript><p role="status">Vui lòng bật JavaScript để sử dụng biểu mẫu này.</p></noscript>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#DEDAD1]" />
          <span className="text-[12px] font-medium text-[#555C54]">hoặc xác thực lại</span>
          <div className="h-px flex-1 bg-[#DEDAD1]" />
        </div>

        <p className="mb-3 text-center text-[12px] text-[#555C54]">{restartHint}</p>
        <GoogleAuthButton intent={restartIntent} label="Xác thực lại với Google" />

        <div className="mt-5 text-center text-[13px]">
          <Link href="/login" className="font-semibold text-[#065F46] hover:underline">
            ← Quay lại đăng nhập
          </Link>
        </div>
      </div>
    </main>
  );
}
