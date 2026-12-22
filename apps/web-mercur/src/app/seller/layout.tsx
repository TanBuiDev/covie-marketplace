import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import { Buildings, ArrowUpRightOnBox, ExclamationCircle } from '@medusajs/icons';
import type { CovieMe, CovieMerchantSummary } from '@/lib/covie-api';
import { ssrRefreshUrl } from '@/lib/auth/ssr-refresh';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { SellerProvider } from '@/components/seller-core/seller-context';
import {
  COVIE_SELLER_MERCHANT_COOKIE,
  COVIE_SELLER_SIDEBAR_COOKIE,
} from '@/components/seller-core/seller-constants';
import { MercurSellerMainLayout } from '@/components/seller-core/main-layout';
import './mercur-seller.css';

export const metadata: Metadata = {
  title: {
    template: '%s | Kênh người bán CoVie',
    default: 'Kênh người bán CoVie',
  },
  robots: { index: false, follow: false },
};

const INTERNAL_API = process.env.COVIE_API_INTERNAL_URL || 'http://127.0.0.1:8081';

type SellerSessionResult =
  | { kind: 'ok'; user: CovieMe; merchants: CovieMerchantSummary[] }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; status?: number; message: string };

async function getSellerSession(): Promise<SellerSessionResult> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');

  if (!cookieHeader) {
    return { kind: 'unauthenticated' };
  }

  try {
    const [meRes, merchantsRes] = await Promise.all([
      fetch(`${INTERNAL_API}/api/v1/me`, {
        headers: { Accept: 'application/json', cookie: cookieHeader },
        cache: 'no-store',
      }),
      fetch(`${INTERNAL_API}/api/v1/me/merchants`, {
        headers: { Accept: 'application/json', cookie: cookieHeader },
        cache: 'no-store',
      }),
    ]);

    if (meRes.status === 401 || merchantsRes.status === 401) {
      return { kind: 'unauthenticated' };
    }
    if (!meRes.ok || !merchantsRes.ok) {
      return {
        kind: 'error',
        status: !merchantsRes.ok ? merchantsRes.status : meRes.status,
        message: 'Không thể tải danh sách cửa hàng được phân quyền từ máy chủ.',
      };
    }

    const user = (await meRes.json()) as CovieMe;
    const rawMerchants = await merchantsRes.json();
    const merchants: CovieMerchantSummary[] = Array.isArray(rawMerchants)
      ? rawMerchants
      : Array.isArray(rawMerchants?.items)
        ? rawMerchants.items
        : [];

    return { kind: 'ok', user, merchants };
  } catch {
    return {
      kind: 'error',
      message: 'Mất kết nối tới CoVie API. Vui lòng thử lại sau giây lát.',
    };
  }
}

function SellerNoMerchantView({ user }: { user: CovieMe }) {
  return (
    <div
      data-mercur-seller=""
      data-testid="seller-no-merchant-state"
      className="flex min-h-svh w-full flex-col items-center justify-center bg-[var(--ms-bg-subtle)] px-4 py-12"
    >
      <div className="ms-card w-full max-w-md p-6 text-center">
        <div className="mb-4 flex justify-center">
          <BrandLogo variant="full" height={28} priority />
        </div>
        <div className="mx-auto flex size-11 items-center justify-center rounded-lg border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[var(--ms-fg-subtle)]">
          <Buildings className="size-5" />
        </div>
        <h1 className="mt-4 text-[17px] font-semibold text-[var(--ms-fg-base)]">
          Tài khoản chưa liên kết cửa hàng
        </h1>
        <p className="mt-2 text-[13px] leading-5 text-[var(--ms-fg-subtle)]">
          Tài khoản <strong>{user.email}</strong> hiện chưa sở hữu hoặc được mời quản lý gian hàng
          nào trên CoVie.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/partner"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[var(--ms-brand)] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[var(--ms-brand-hover)]"
          >
            <span>Đăng ký mở gian hàng</span>
            <ArrowUpRightOnBox className="size-3.5" />
          </Link>
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-4 text-[13px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
          >
            Về chợ CoVie
          </Link>
        </div>
      </div>
    </div>
  );
}

function SellerSessionErrorView({ status, message }: { status?: number; message: string }) {
  return (
    <div
      data-mercur-seller=""
      data-testid="seller-session-error"
      className="flex min-h-svh w-full flex-col items-center justify-center bg-[var(--ms-bg-subtle)] px-4 py-12"
    >
      <div className="ms-card w-full max-w-md p-6 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-lg bg-[var(--ms-tag-red-bg)] text-[var(--ms-fg-error)]">
          <ExclamationCircle className="size-5" />
        </div>
        <h1 className="mt-4 text-[16px] font-semibold text-[var(--ms-fg-base)]">
          Không thể xác thực Kênh người bán
        </h1>
        <p className="mt-2 text-[13px] text-[var(--ms-fg-subtle)]">
          {message}
          {status ? ` (HTTP ${status})` : ''}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link
            href="/seller"
            className="inline-flex h-9 items-center rounded-md bg-[var(--ms-brand)] px-4 text-[13px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
          >
            Thử lại
          </Link>
          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-4 text-[13px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
          >
            Về chợ CoVie
          </Link>
        </div>
      </div>
    </div>
  );
}

export default async function SellerRootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const session = await getSellerSession();

  if (session.kind === 'unauthenticated') {
    const requestedPath = (await headers()).get('x-covie-pathname') || '/seller';
    redirect(ssrRefreshUrl(requestedPath.startsWith('/seller') ? requestedPath : '/seller'));
  }

  if (session.kind === 'error') {
    return <SellerSessionErrorView status={session.status} message={session.message} />;
  }

  if (session.merchants.length === 0) {
    return <SellerNoMerchantView user={session.user} />;
  }

  // Server-validate persisted merchant cookie against the authoritative membership allowlist
  const requestedCookieId = cookieStore.get(COVIE_SELLER_MERCHANT_COOKIE)?.value?.trim() || '';
  const matchedMerchant = session.merchants.find((m) => m.id === requestedCookieId);
  const initialMerchantId = matchedMerchant ? matchedMerchant.id : session.merchants[0].id;
  const initialInvalidScopeNotice =
    requestedCookieId && !matchedMerchant
      ? 'Cửa hàng đã lưu trước đó không còn nằm trong danh sách quyền của bạn. Hệ thống đã chuyển về cửa hàng hợp lệ.'
      : null;

  const sidebarCookie = cookieStore.get(COVIE_SELLER_SIDEBAR_COOKIE)?.value;
  const defaultDesktopOpen = sidebarCookie !== 'false';

  return (
    <Suspense fallback={<div data-mercur-seller="" className="min-h-svh w-full bg-[var(--ms-bg-subtle)]" />}>
      <SellerProvider
        initialUser={session.user}
        initialMerchants={session.merchants}
        initialMerchantId={initialMerchantId}
        initialInvalidScopeNotice={initialInvalidScopeNotice}
      >
        <MercurSellerMainLayout defaultDesktopOpen={defaultDesktopOpen}>
          {children}
        </MercurSellerMainLayout>
      </SellerProvider>
    </Suspense>
  );
}
