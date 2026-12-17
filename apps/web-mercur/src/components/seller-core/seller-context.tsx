'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { clientApi, type CovieMe, type CovieMerchantSummary } from '@/lib/covie-api';
import { COVIE_THEME_KEY } from '@/components/brand/ThemeToggleButton';
import {
  canReachSellerRoute,
  getMerchantCapabilities,
  merchantRoleAllows,
  type MerchantCapabilityCode,
} from './route-permissions';

import {
  COVIE_SELLER_MERCHANT_COOKIE,
  COVIE_SELLER_THEME_KEY,
} from './seller-constants';
export { COVIE_SELLER_MERCHANT_COOKIE, COVIE_SELLER_THEME_KEY };

export interface SellerContextValue {
  user: CovieMe;
  merchants: CovieMerchantSummary[];
  activeMerchant: CovieMerchantSummary;
  activeMerchantId: string;
  capabilities: Set<MerchantCapabilityCode>;
  can: (capability: MerchantCapabilityCode) => boolean;
  canReach: (pathname: string) => boolean;
  selectMerchant: (merchantId: string) => void;
  refreshMerchants: () => Promise<void>;
  /** Monotonically incremented whenever merchant scope changes to invalidate stale fetches */
  scopeVersion: number;
  invalidScopeNotice: string | null;
  dismissInvalidScopeNotice: () => void;
  isDark: boolean;
  toggleTheme: () => void;
  logout: () => Promise<void>;
}

const SellerContext = React.createContext<SellerContextValue | null>(null);

function readStoredSellerTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    return localStorage.getItem(COVIE_SELLER_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applySellerThemeToDom(mode: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  delete root.dataset.orbynAdminTheme;
  root.dataset.mercurSellerTheme = mode;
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
  delete root.dataset.mercurSellerTheme;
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

function subscribeSellerTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-mercur-seller-theme', 'class'],
  });
  return () => observer.disconnect();
}

function getSellerThemeSnapshot() {
  const root = document.documentElement;
  if (root.dataset.mercurSellerTheme) {
    return root.dataset.mercurSellerTheme === 'dark';
  }
  return root.classList.contains('dark');
}

function getSellerThemeServerSnapshot() {
  return false;
}

function persistMerchantCookie(merchantId: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${COVIE_SELLER_MERCHANT_COOKIE}=${encodeURIComponent(merchantId)}; path=/; max-age=2592000; SameSite=Lax`;
}

export function SellerProvider({
  initialUser,
  initialMerchants,
  initialMerchantId,
  initialInvalidScopeNotice = null,
  children,
}: {
  initialUser: CovieMe;
  initialMerchants: CovieMerchantSummary[];
  initialMerchantId: string;
  initialInvalidScopeNotice?: string | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [merchants, setMerchants] = React.useState<CovieMerchantSummary[]>(initialMerchants);
  const [selectedId, setSelectedId] = React.useState<string>(initialMerchantId);
  const [scopeVersion, setScopeVersion] = React.useState<number>(1);
  const [invalidScopeNotice, setInvalidScopeNotice] = React.useState<string | null>(
    initialInvalidScopeNotice
  );

  const isDark = React.useSyncExternalStore(
    subscribeSellerTheme,
    getSellerThemeSnapshot,
    getSellerThemeServerSnapshot
  );

  // Sync isolated Seller theme on mount and restore Storefront theme on unmount
  React.useEffect(() => {
    applySellerThemeToDom(readStoredSellerTheme());
    return () => {
      restoreStorefrontThemeOnDom();
    };
  }, []);

  // Validate `?merchantId=` query param strictly against server-authorized merchants allowlist
  const queryMerchantId = searchParams?.get('merchantId')?.trim() || '';
  const queryMatch = React.useMemo(
    () => (queryMerchantId ? merchants.find((m) => m.id === queryMerchantId) || null : null),
    [queryMerchantId, merchants]
  );

  const [dismissedQueryId, setDismissedQueryId] = React.useState<string>('');

  const activeMerchant = React.useMemo(() => {
    if (queryMatch) return queryMatch;
    return merchants.find((m) => m.id === selectedId) || merchants[0];
  }, [queryMatch, merchants, selectedId]);

  const derivedInvalidScopeNotice = React.useMemo(() => {
    if (queryMerchantId && !queryMatch && dismissedQueryId !== queryMerchantId) {
      return `Không tìm thấy hoặc không có quyền truy cập cửa hàng "${queryMerchantId}". Đang giữ phạm vi cửa hàng hợp lệ hiện tại.`;
    }
    return invalidScopeNotice;
  }, [queryMerchantId, queryMatch, dismissedQueryId, invalidScopeNotice]);

  // Persist validated merchant cookie without triggering synchronous setState in effect
  React.useEffect(() => {
    if (activeMerchant?.id) {
      persistMerchantCookie(activeMerchant.id);
    }
  }, [activeMerchant?.id]);

  const activeRole = activeMerchant.currentUserRole;
  const capabilities = React.useMemo(
    () => getMerchantCapabilities(activeRole),
    [activeRole]
  );

  const selectMerchant = React.useCallback(
    (merchantId: string) => {
      const target = merchants.find((m) => m.id === merchantId);
      if (!target) {
        setInvalidScopeNotice('Cửa hàng được chọn không thuộc danh sách quyền hợp lệ của tài khoản.');
        return;
      }
      if (target.id === selectedId) return;
      setSelectedId(target.id);
      setScopeVersion((v) => v + 1);
      setInvalidScopeNotice(null);
      persistMerchantCookie(target.id);

      // Clean stale `?merchantId=` query if present so URL & cookie stay synchronized
      if (searchParams?.has('merchantId')) {
        const next = new URLSearchParams(searchParams.toString());
        next.set('merchantId', target.id);
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
      } else {
        router.refresh();
      }
    },
    [merchants, selectedId, searchParams, pathname, router]
  );

  const refreshMerchants = React.useCallback(async () => {
    const res = await clientApi<CovieMerchantSummary[]>('/me/merchants');
    if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
      setMerchants(res.data);
      if (!res.data.some((m) => m.id === selectedId)) {
        setSelectedId(res.data[0].id);
        persistMerchantCookie(res.data[0].id);
        setScopeVersion((v) => v + 1);
      }
    }
  }, [selectedId]);

  const toggleTheme = React.useCallback(() => {
    const nextMode: 'light' | 'dark' = getSellerThemeSnapshot() ? 'light' : 'dark';
    applySellerThemeToDom(nextMode);
    try {
      localStorage.setItem(COVIE_SELLER_THEME_KEY, nextMode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await clientApi('/auth/logout', { method: 'POST' });
    } catch {
      // continue to redirect
    } finally {
      if (typeof document !== 'undefined') {
        document.cookie = `${COVIE_SELLER_MERCHANT_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
      }
      restoreStorefrontThemeOnDom();
      router.push('/login');
      router.refresh();
    }
  }, [router]);

  const value = React.useMemo<SellerContextValue>(
    () => ({
      user: initialUser,
      merchants,
      activeMerchant,
      activeMerchantId: activeMerchant.id,
      capabilities,
      can: (cap) => merchantRoleAllows(activeMerchant.currentUserRole, cap),
      canReach: (path) => canReachSellerRoute(activeMerchant.currentUserRole, path),
      selectMerchant,
      refreshMerchants,
      scopeVersion,
      invalidScopeNotice: derivedInvalidScopeNotice,
      dismissInvalidScopeNotice: () => {
        setInvalidScopeNotice(null);
        if (queryMerchantId && !queryMatch) setDismissedQueryId(queryMerchantId);
      },
      isDark,
      toggleTheme,
      logout,
    }),
    [
      initialUser,
      merchants,
      activeMerchant,
      capabilities,
      selectMerchant,
      refreshMerchants,
      scopeVersion,
      derivedInvalidScopeNotice,
      queryMerchantId,
      queryMatch,
      isDark,
      toggleTheme,
      logout,
    ]
  );

  return <SellerContext.Provider value={value}>{children}</SellerContext.Provider>;
}

export function useSeller(): SellerContextValue {
  const ctx = React.useContext(SellerContext);
  if (!ctx) {
    throw new Error('useSeller must be used inside SellerProvider (under /seller layout).');
  }
  return ctx;
}
