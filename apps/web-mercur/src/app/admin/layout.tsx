import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import Link from 'next/link';
import { IconAlertTriangle, IconArrowLeft, IconRefresh } from '@tabler/icons-react';
import type { CovieMe } from '@/lib/covie-api';
import { ssrRefreshUrl } from '@/lib/auth/ssr-refresh';
import { OrbynAdminShell } from '@/components/admin-core/orbyn-admin-shell';
import './orbyn-admin.css';

export const metadata: Metadata = {
  title: {
    template: '%s | Quản trị CoVie',
    default: 'Bảng điều khiển Quản trị CoVie',
  },
  robots: { index: false, follow: false },
};

const INTERNAL_API = process.env.COVIE_API_INTERNAL_URL || 'http://127.0.0.1:8081';

interface AdminAccessMePayload {
  userId: string;
  globalRoles: string[];
  adminGroups: string[];
  systemAdmin: boolean;
  financeRole?: string | null;
}

type AdminSessionResult =
  | { kind: 'ok'; user: CovieMe; adminGroups: string[] }
  | { kind: 'unauthenticated' }
  | { kind: 'forbidden' }
  | { kind: 'error'; status?: number; message: string };

/**
 * Authoritative server-side Admin RBAC resolver (AD-09):
 * - Relies strictly on backend `/api/v1/admin/access/me` (which enforces AdminAccessPolicy
 *   and backward-compatible legacy global ADMIN mapping on the server).
 * - NEVER falls back to client/global role guesses when `/api/v1/admin/access/me` errors;
 *   any 5xx or network error fails closed with an explicit retry screen.
 */
async function getAdminSession(): Promise<AdminSessionResult> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');

  if (!cookieHeader) {
    return { kind: 'unauthenticated' };
  }

  try {
    const [meRes, accessRes] = await Promise.all([
      fetch(`${INTERNAL_API}/api/v1/me`, {
        headers: { Accept: 'application/json', cookie: cookieHeader },
        cache: 'no-store',
      }),
      fetch(`${INTERNAL_API}/api/v1/admin/access/me`, {
        headers: { Accept: 'application/json', cookie: cookieHeader },
        cache: 'no-store',
      }),
    ]);

    if (meRes.status === 401 || accessRes.status === 401) {
      return { kind: 'unauthenticated' };
    }
    if (accessRes.status === 403) {
      return { kind: 'forbidden' };
    }
    if (!meRes.ok || !accessRes.ok) {
      return {
        kind: 'error',
        status: !accessRes.ok ? accessRes.status : meRes.status,
        message: 'Không thể xác minh nhóm quyền quản trị từ máy chủ lúc này.',
      };
    }

    const user = (await meRes.json()) as CovieMe;
    const access = (await accessRes.json()) as AdminAccessMePayload;
    const adminGroups = Array.isArray(access.adminGroups) ? access.adminGroups : [];

    if (adminGroups.length === 0) {
      return { kind: 'forbidden' };
    }

    return { kind: 'ok', user, adminGroups };
  } catch {
    return {
      kind: 'error',
      message: 'Mất kết nối tới dịch vụ xác thực quyền quản trị. Hệ thống đã tự động khóa phiên.',
    };
  }
}

function AdminAccessUnavailable({ status, message }: { status?: number; message: string }) {
  return (
    <div
      data-orbyn-admin=""
      data-testid="admin-access-fail-closed"
      className="flex min-h-svh w-full items-center justify-center bg-background px-4 py-12 text-foreground"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400">
          <IconAlertTriangle className="size-6" />
        </div>
        <h1 className="text-lg font-semibold tracking-tight">
          Tạm thời không xác minh được quyền quản trị
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {message}
          {status ? ` (HTTP ${status})` : ''}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Vì lý do bảo mật, CoVie Admin Console không tự cấp quyền dự phòng khi dịch vụ kiểm tra quyền gặp sự cố.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <a
            href="/admin"
            data-testid="admin-access-retry-btn"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            <IconRefresh className="size-4" /> Thử tải lại
          </a>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <IconArrowLeft className="size-4" /> Về chợ CoVie
          </Link>
        </div>
      </div>
    </div>
  );
}

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const session = await getAdminSession();

  if (session.kind === 'unauthenticated') {
    const requestedPath = (await headers()).get('x-covie-pathname') || '/admin';
    redirect(ssrRefreshUrl(requestedPath.startsWith('/admin') ? requestedPath : '/admin'));
  }

  if (session.kind === 'forbidden') {
    forbidden();
  }

  if (session.kind === 'error') {
    return <AdminAccessUnavailable status={session.status} message={session.message} />;
  }

  const sidebarCookie = cookieStore.get('covie_admin_sidebar')?.value;
  const defaultSidebarOpen = sidebarCookie !== 'false';

  return (
    <OrbynAdminShell
      key={JSON.stringify([session.user.id ?? session.user.userId ?? session.user.email, [...session.adminGroups].sort()])}
      initialUser={session.user}
      adminGroups={session.adminGroups}
      defaultSidebarOpen={defaultSidebarOpen}
    >
      {children}
    </OrbynAdminShell>
  );
}
