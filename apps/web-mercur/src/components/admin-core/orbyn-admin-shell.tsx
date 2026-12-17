'use client';

import * as React from 'react';
import { clientApi, type CovieMe } from '@/lib/covie-api';
import { TooltipProvider } from './ui/tooltip';
import { SidebarInset, SidebarProvider } from './ui/sidebar';
import { AdminSidebar } from './admin-sidebar';
import { AdminHeader } from './admin-header';

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

function getThemeSnapshot() {
  return document.documentElement.classList.contains('dark');
}

function getThemeServerSnapshot() {
  return false;
}

/** Ported from OrbynAdmin src/app/(app)/layout.tsx (MIT) */
export function OrbynAdminShell({
  initialUser,
  adminGroups = ['SYSTEM_ADMIN'],
  defaultSidebarOpen = true,
  children,
}: {
  initialUser: CovieMe;
  adminGroups?: string[];
  defaultSidebarOpen?: boolean;
  children: React.ReactNode;
}) {
  const isDark = React.useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot
  );
  const [openModerationCount, setOpenModerationCount] = React.useState<number>(0);

  React.useEffect(() => {
    let active = true;
    clientApi<{ openModerationCases?: number }>('/admin/analytics/overview').then((res) => {
      if (!active) return;
      if (res.ok && typeof res.data?.openModerationCases === 'number') {
        setOpenModerationCount(res.data.openModerationCases);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleTheme = React.useCallback(() => {
    const root = document.documentElement;
    const nextDark = !root.classList.contains('dark');
    if (nextDark) {
      root.classList.add('dark');
      root.dataset.theme = 'dark';
      root.style.colorScheme = 'dark';
      try {
        localStorage.setItem('covie_theme', 'dark');
      } catch {
        // ignore storage errors
      }
    } else {
      root.classList.remove('dark');
      root.dataset.theme = 'light';
      root.style.colorScheme = 'light';
      try {
        localStorage.setItem('covie_theme', 'light');
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  return (
    <div data-orbyn-admin="" data-testid="orbyn-admin-shell">
      <TooltipProvider delayDuration={0}>
        <SidebarProvider defaultOpen={defaultSidebarOpen}>
          <AdminSidebar
            initialUser={initialUser}
            adminGroups={adminGroups}
            openModerationCount={openModerationCount}
            isDark={isDark}
            onToggleTheme={toggleTheme}
          />
          <SidebarInset>
            <AdminHeader
              initialUser={initialUser}
              openModerationCount={openModerationCount}
              isDark={isDark}
              onToggleTheme={toggleTheme}
            />
            <main id="main-content" className="app-main min-w-0 flex-1 p-4 md:p-6">
              {children}
            </main>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </div>
  );
}
