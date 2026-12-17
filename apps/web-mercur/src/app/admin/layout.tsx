import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import type { CovieMe } from '@/lib/covie-api';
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

async function getAdminSession(): Promise<{ user: CovieMe; adminGroups: string[] } | null> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');

  if (!cookieHeader) {
    return null;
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
    if (!meRes.ok) return null;
    const user = (await meRes.json()) as CovieMe;

    let adminGroups: string[] = [];
    if (accessRes.ok) {
      const access = (await accessRes.json()) as AdminAccessMePayload;
      adminGroups = Array.isArray(access.adminGroups) ? access.adminGroups : [];
    } else {
      const roles = user.globalRoles || user.roles || [];
      if (roles.includes('ADMIN')) {
        adminGroups = ['SYSTEM_ADMIN', 'MODERATION', 'FINANCE', 'SUPPORT'];
      }
    }

    return { user, adminGroups };
  } catch {
    return null;
  }
}

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const session = await getAdminSession();

  if (!session) {
    redirect('/login?next=/admin');
  }

  if (session.adminGroups.length === 0) {
    forbidden();
  }

  const sidebarCookie = cookieStore.get('covie_admin_sidebar')?.value;
  const defaultSidebarOpen = sidebarCookie !== 'false';

  return (
    <OrbynAdminShell
      initialUser={session.user}
      adminGroups={session.adminGroups}
      defaultSidebarOpen={defaultSidebarOpen}
    >
      {children}
    </OrbynAdminShell>
  );
}
