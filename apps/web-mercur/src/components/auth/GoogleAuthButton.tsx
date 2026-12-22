'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

export type GoogleAuthStatus = 'loading' | 'configured' | 'unconfigured' | 'error';
export type GoogleAuthIntent = 'LOGIN' | 'PASSWORD_RESET';

export function useGoogleAuthConfigured() {
  const [status, setStatus] = useState<GoogleAuthStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/auth/google/status', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { configured?: boolean; enabled?: boolean };
        const ok = Boolean(data?.configured ?? data?.enabled);
        if (!cancelled) setStatus(ok ? 'configured' : 'unconfigured');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  return { status, retry };
}

function GoogleMark() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

import { safeReturnTo } from '@/lib/auth/return-to';

interface GoogleAuthButtonProps {
  intent?: GoogleAuthIntent;
  rememberMe?: boolean;
  returnTo?: string;
  label?: string;
  variant?: 'primary' | 'secondary';
  testId?: string;
}

export function GoogleAuthButton({
  intent = 'LOGIN',
  rememberMe = false,
  returnTo = '/',
  label = 'Tiếp tục với Google',
  variant = 'secondary',
  testId = 'google-auth-btn',
}: GoogleAuthButtonProps) {
  const { status, retry } = useGoogleAuthConfigured();
  const safeDest = safeReturnTo(returnTo);
  const href = `/api/v1/auth/google/start?intent=${encodeURIComponent(intent)}&rememberMe=${rememberMe ? 'true' : 'false'}&returnTo=${encodeURIComponent(safeDest)}`;

  const baseClass =
    variant === 'primary'
      ? 'covie-btn-primary flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#047857] text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B]'
      : 'flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-[#DEDAD1] bg-white text-[14px] font-semibold text-[#252824] shadow-[0_1px_2px_rgba(37,40,36,0.04)] transition-colors duration-150 hover:bg-[#FAF8F4]';

  if (status === 'configured') {
    return (
      <a href={href} data-testid={testId} className={baseClass}>
        {variant === 'primary' ? (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white">
            <GoogleMark />
          </span>
        ) : (
          <GoogleMark />
        )}
        <span>{label}</span>
      </a>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled
        data-testid={testId}
        className="flex h-12 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-full border border-[#DEDAD1] bg-[#EBE9E3] text-[14px] font-semibold text-[#62685F]"
      >
        {status === 'loading' ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <GoogleMark />
        )}
        <span>{status === 'loading' ? 'Đang kiểm tra Google...' : label}</span>
      </button>
      {status === 'unconfigured' && (
        <p className="text-center text-[12px] text-[#555C54]" role="status">
          Đăng nhập/đăng ký bằng Google hiện chưa được cấu hình trên máy chủ này.
        </p>
      )}
      {status === 'error' && (
        <div className="flex items-center justify-center gap-2 text-[12px] text-[#942F28]" role="status">
          <span>Không kiểm tra được trạng thái Google.</span>
          <button type="button" onClick={retry} className="font-semibold underline">
            Thử lại
          </button>
        </div>
      )}
    </div>
  );
}
