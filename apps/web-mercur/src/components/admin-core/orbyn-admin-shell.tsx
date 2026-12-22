'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { IconShieldLock, IconArrowLeft } from '@tabler/icons-react';
import { clientApi, type CovieMe } from '@/lib/covie-api';
import { COVIE_THEME_KEY } from '@/components/brand/ThemeToggleButton';
import { canAccessAdminPath, hasAnyAdminGroup } from './nav-config';
import { TooltipProvider } from './ui/tooltip';
import { SidebarInset, SidebarProvider } from './ui/sidebar';
import { AdminSidebar } from './admin-sidebar';
import { AdminHeader } from './admin-header';
import { Button } from './ui/button';

export const COVIE_ADMIN_THEME_KEY = 'covie_admin_theme';

function readStoredAdminTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    return localStorage.getItem(COVIE_ADMIN_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyAdminThemeToDom(mode: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.orbynAdminTheme = mode;
  if (mode === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
}

function restoreStorefrontThemeOnDom() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  delete root.dataset.orbynAdminTheme;
  try {
    const saved = localStorage.getItem(COVIE_THEME_KEY);
    const dark =
      saved === 'dark' ||
      (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) {
      root.classList.add('dark');
      root.dataset.theme = 'dark';
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.dataset.theme = 'light';
      root.style.colorScheme = 'light';
    }
  } catch {
    root.classList.remove('dark');
    root.dataset.theme = 'light';
    root.style.colorScheme = 'light';
  }
}

function subscribeAdminTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-orbyn-admin-theme', 'class'],
  });
  return () => observer.disconnect();
}

function getAdminThemeSnapshot() {
  const root = document.documentElement;
  if (root.dataset.orbynAdminTheme) {
    return root.dataset.orbynAdminTheme === 'dark';
  }
  return root.classList.contains('dark');
}

function getAdminThemeServerSnapshot() {
  return false;
}

/** Ported from OrbynAdmin src/app/(app)/layout.tsx (MIT) */
export function OrbynAdminShell({
  initialUser,
  adminGroups,
  defaultSidebarOpen = true,
  children,
}: {
  initialUser: CovieMe;
  adminGroups: string[];
  defaultSidebarOpen?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/admin';
  const router = useRouter();
  const isDark = React.useSyncExternalStore(
    subscribeAdminTheme,
    getAdminThemeSnapshot,
    getAdminThemeServerSnapshot
  );
  const [openModerationCount, setOpenModerationCount] = React.useState<number>(0);

  const canSeeModeration = hasAnyAdminGroup(adminGroups, ['SYSTEM_ADMIN', 'MODERATION']);
  const canAccessCurrentRoute = canAccessAdminPath(pathname, adminGroups);

  // Sync isolated Admin theme on mount and restore Storefront theme on unmount (AD-04)
  React.useEffect(() => {
    applyAdminThemeToDom(readStoredAdminTheme());
    return () => {
      restoreStorefrontThemeOnDom();
    };
  }, []);

  // Refresh the badge at most once per minute on navigation within this mounted, identity-keyed shell,
  // and skip on `/admin` where dashboard already fetches `/admin/analytics/overview` (AD-10).
  const badgeLastRead = React.useRef(0);
  const shouldReadBadge = canSeeModeration && pathname !== '/admin';
  React.useEffect(() => {
    if (!shouldReadBadge || Date.now() - badgeLastRead.current < 60_000) return;
    let active = true;
    clientApi<{ openModerationCases?: number }>('/admin/analytics/overview').then((res) => {
      if (!active) return;
      if (res.ok && typeof res.data?.openModerationCases === 'number') {
        badgeLastRead.current = Date.now();
        setOpenModerationCount(res.data.openModerationCases);
      }
    });
    return () => {
      active = false;
    };
  }, [shouldReadBadge, pathname]);

  const toggleTheme = React.useCallback(() => {
    const nextMode: 'light' | 'dark' = getAdminThemeSnapshot() ? 'light' : 'dark';
    applyAdminThemeToDom(nextMode);
    try {
      localStorage.setItem(COVIE_ADMIN_THEME_KEY, nextMode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleLogout = React.useCallback(async () => {
    try {
      await clientApi('/auth/logout', { method: 'POST' });
    } catch {
      // still redirect to clear client state
    } finally {
      restoreStorefrontThemeOnDom();
      router.push('/login');
      router.refresh();
    }
  }, [router]);

  return (
    <div
      data-orbyn-admin=""
      data-admin-theme={isDark ? 'dark' : 'light'}
      data-testid="orbyn-admin-shell"
    >
      <TooltipProvider delayDuration={0}>
        <SidebarProvider defaultOpen={defaultSidebarOpen}>
          <AdminSidebar
            initialUser={initialUser}
            adminGroups={adminGroups}
            openModerationCount={canSeeModeration ? openModerationCount : 0}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            onLogout={handleLogout}
          />
          <SidebarInset>
            <AdminHeader
              initialUser={initialUser}
              adminGroups={adminGroups}
              openModerationCount={canSeeModeration ? openModerationCount : 0}
              isDark={isDark}
              onToggleTheme={toggleTheme}
              onLogout={handleLogout}
            />
            <main id="main-content" className="app-main min-w-0 flex-1 p-4 md:p-6">
              {canAccessCurrentRoute ? (
                children
              ) : (
                <div
                  data-testid="admin-route-forbidden"
                  className="mx-auto my-12 max-w-lg rounded-2xl border border-border bg-card p-6 text-center shadow-sm"
                >
                  <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <IconShieldLock className="size-6" />
                  </div>
                  <h1 className="text-lg font-semibold text-foreground">
                    Không có quyền truy cập khu vực này (403)
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Nhóm quyền hiện tại ({adminGroups.join(', ')}) không được phép xem hoặc thao tác
                    trên đường dẫn <span className="font-mono text-xs">{pathname}</span>.
                  </p>
                  <div className="mt-5 flex justify-center gap-2">
                    <Button asChild size="sm">
                      <Link href="/admin">
                        <IconArrowLeft className="size-4" /> Về bảng điều khiển
                      </Link>
                    </Button>
                  </div>
                </div>
              )}
            </main>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </div>
  );
}
