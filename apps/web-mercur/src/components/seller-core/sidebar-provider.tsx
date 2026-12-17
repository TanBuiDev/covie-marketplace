'use client';

/**
 * Ported (L1) from Mercur packages/dashboard-shared/src/providers/sidebar-provider/
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004).
 * Uses Next.js `usePathname` instead of `react-router-dom` `useLocation`.
 */

import * as React from 'react';
import { usePathname } from 'next/navigation';

export type SidebarState = 'expanded' | 'collapsed';

import { COVIE_SELLER_SIDEBAR_COOKIE } from './seller-constants';
export { COVIE_SELLER_SIDEBAR_COOKIE };

/**
 * Applied to sidebar content that collapses cleanly into the 52px icon rail.
 * Directly preserved from Mercur `sidebar-provider/classes.ts`.
 */
export const SIDEBAR_RAIL_FADE = [
  'transition-opacity duration-150 delay-100 ease-out motion-reduce:transition-none',
  'group-data-[state=collapsed]/sidebar:opacity-0 group-data-[state=collapsed]/sidebar:pointer-events-none',
  'group-data-[state=collapsed]/sidebar:delay-0 group-data-[state=collapsed]/sidebar:duration-75',
].join(' ');

export const SIDEBAR_MENU_CONTENT =
  'w-[var(--radix-dropdown-menu-trigger-width)] min-w-[212px]';

export interface SidebarContextValue {
  state: SidebarState;
  desktop: boolean;
  mobile: boolean;
  toggle: (view: 'desktop' | 'mobile') => void;
  setDesktop: React.Dispatch<React.SetStateAction<boolean>>;
  setMobile: React.Dispatch<React.SetStateAction<boolean>>;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

export function SellerSidebarProvider({
  defaultDesktopOpen = true,
  children,
}: {
  defaultDesktopOpen?: boolean;
  children: React.ReactNode;
}) {
  const [desktop, setDesktop] = React.useState(defaultDesktopOpen);
  const pathname = usePathname() || '/seller';
  const [mobileOpenPath, setMobileOpenPath] = React.useState<string | null>(null);
  const mobile = mobileOpenPath === pathname;

  const setMobile = React.useCallback<React.Dispatch<React.SetStateAction<boolean>>>(
    (action) => {
      setMobileOpenPath((prev) => {
        const currentlyOpen = prev === pathname;
        const nextOpen = typeof action === 'function' ? action(currentlyOpen) : action;
        return nextOpen ? pathname : null;
      });
    },
    [pathname]
  );

  const toggle = React.useCallback(
    (view: 'desktop' | 'mobile') => {
      if (view === 'desktop') {
        setDesktop((open) => {
          const next = !open;
          if (typeof document !== 'undefined') {
            document.cookie = `${COVIE_SELLER_SIDEBAR_COOKIE}=${next ? 'true' : 'false'}; path=/; max-age=2592000; SameSite=Lax`;
          }
          return next;
        });
      } else {
        setMobile((open) => !open);
      }
    },
    [setMobile]
  );

  const value = React.useMemo<SidebarContextValue>(
    () => ({
      state: desktop ? 'expanded' : 'collapsed',
      desktop,
      mobile,
      toggle,
      setDesktop,
      setMobile,
    }),
    [desktop, mobile, toggle, setMobile]
  );

  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSellerSidebar(): SidebarContextValue {
  const ctx = React.useContext(SidebarContext);
  if (!ctx) {
    throw new Error('useSellerSidebar must be used within SellerSidebarProvider');
  }
  return ctx;
}
