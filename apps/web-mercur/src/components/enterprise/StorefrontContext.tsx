'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { clientApi, CovieCart, CovieMe, CovieMerchantSummary } from '@/lib/covie-api';
import {
  COVIE_AREA_COOKIE,
  CovieAreaPreset,
  resolveAreaPreset,
} from '@/lib/covie-areas';

interface StorefrontContextValue {
  user: CovieMe | null;
  isAdmin: boolean;
  myMerchants: CovieMerchantSummary[];
  isAuthLoading: boolean;
  carts: CovieCart[];
  totalCartItems: number;
  isCartOpen: boolean;
  isMutatingCart: boolean;
  cartError: string | null;
  activeArea: CovieAreaPreset;
  selectedArea: string;
  areaNotice: string | null;
  selectAreaPreset: (idOrLabel: string, customNotice?: string | null) => void;
  setSelectedArea: (area: string) => void;
  setAreaNotice: (msg: string | null) => void;
  openCart: () => void;
  closeCart: () => void;
  refreshSession: () => Promise<void>;
  refreshCarts: () => Promise<void>;
  addToCart: (locationVariantId: string, quantity?: number, itemTitle?: string) => Promise<boolean>;
  updateCartItemQuantity: (cartId: string, itemId: string, quantity: number, version: number) => Promise<boolean>;
  removeCartItem: (cartId: string, itemId: string, version: number) => Promise<boolean>;
  logout: () => Promise<void>;
}

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

export function StorefrontProvider({
  children,
  initialAreaId,
}: {
  children: React.ReactNode;
  initialAreaId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<CovieMe | null>(null);
  const [myMerchants, setMyMerchants] = useState<CovieMerchantSummary[]>([]);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [carts, setCarts] = useState<CovieCart[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMutatingCart, setIsMutatingCart] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [activeArea, setActiveArea] = useState<CovieAreaPreset>(() =>
    resolveAreaPreset(initialAreaId)
  );
  const [areaNotice, setAreaNotice] = useState<string | null>(null);

  // Guard against rapid double-click creating duplicate mutations
  const mutatingRef = useRef(false);

  const selectAreaPreset = useCallback(
    (idOrLabel: string, customNotice?: string | null) => {
      const preset = resolveAreaPreset(idOrLabel);
      setActiveArea(preset);
      if (typeof document !== 'undefined') {
        document.cookie = `${COVIE_AREA_COOKIE}=${encodeURIComponent(preset.id)}; path=/; max-age=2592000; SameSite=Lax`;
      }
      if (customNotice !== undefined) {
        setAreaNotice(customNotice);
      } else if (!preset.inCoverage) {
        setAreaNotice(
          'Khu vực này hiện chưa có cửa hàng phủ sóng. Đang hiển thị gợi ý gần nhất tại TP. Hồ Chí Minh.'
        );
      } else {
        setAreaNotice(null);
      }
      router.refresh();
    },
    [router]
  );

  const setSelectedArea = useCallback(
    (area: string) => {
      selectAreaPreset(area);
    },
    [selectAreaPreset]
  );

  const refreshCarts = useCallback(async () => {
    setCartError(null);
    const res = await clientApi<CovieCart[]>('/me/carts');
    if (res.ok && Array.isArray(res.data)) {
      setCarts(res.data);
    } else if (res.status === 401) {
      setCarts([]);
    } else if (!res.ok) {
      setCartError(res.error || 'Không thể tải giỏ hàng lúc này.');
    }
  }, []);

  const refreshMerchants = useCallback(async () => {
    const res = await clientApi<CovieMerchantSummary[]>('/me/merchants');
    if (res.ok && Array.isArray(res.data)) {
      setMyMerchants(res.data);
    } else {
      setMyMerchants([]);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setIsAuthLoading(true);
    try {
      const res = await fetch('/api/session', { credentials: 'include', cache: 'no-store' });
      const data = (await res.json().catch(() => ({ user: null }))) as { user: CovieMe | null };
      if (data?.user) {
        setUser(data.user);
        await Promise.all([refreshCarts(), refreshMerchants()]);
      } else {
        setUser(null);
        setCarts([]);
        setMyMerchants([]);
      }
    } catch {
      setUser(null);
      setCarts([]);
      setMyMerchants([]);
    }
    setIsAuthLoading(false);
  }, [refreshCarts, refreshMerchants]);

  // Ensure Storefront theme preference (`covie_theme`) is restored if navigating back from `/admin` (AD-04)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    delete root.dataset.orbynAdminTheme;
    try {
      const saved = localStorage.getItem('covie_theme');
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
      // ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/session', { credentials: 'include', cache: 'no-store' })
      .then((res) => res.json().catch(() => ({ user: null })))
      .then(async (data: { user: CovieMe | null }) => {
        if (!active) return;
        if (data?.user) {
          setUser(data.user);
          await Promise.all([refreshCarts(), refreshMerchants()]);
        } else {
          setUser(null);
          setCarts([]);
          setMyMerchants([]);
        }
        if (active) setIsAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setCarts([]);
        setMyMerchants([]);
        setIsAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshCarts, refreshMerchants]);

  const addToCart = useCallback(
    async (locationVariantId: string, quantity = 1, itemTitle?: string): Promise<boolean> => {
      if (!locationVariantId) {
        toast.error('Mặt hàng này hiện chưa mở bán tại khu vực của bạn.');
        return false;
      }
      if (mutatingRef.current) return false;
      mutatingRef.current = true;

      setCartError(null);
      setIsMutatingCart(true);
      const res = await clientApi<CovieCart>('/me/carts/items', {
        method: 'POST',
        body: { locationVariantId, quantity },
      });
      setIsMutatingCart(false);
      mutatingRef.current = false;

      if (res.status === 401) {
        const nextUrl = encodeURIComponent(pathname || '/');
        toast.info('Vui lòng đăng nhập để thêm vào giỏ hàng CoVie.', {
          action: {
            label: 'Đăng nhập',
            onClick: () => router.push(`/login?next=${nextUrl}`),
          },
        });
        return false;
      }

      if (!res.ok) {
        const errText = res.error || 'Không thể thêm vào giỏ hàng.';
        setCartError(errText);
        toast.error(errText);
        return false;
      }

      await refreshCarts();
      setIsCartOpen(true);
      toast.success(itemTitle ? `Đã thêm “${itemTitle}” vào giỏ hàng` : 'Đã thêm vào giỏ hàng');
      return true;
    },
    [pathname, refreshCarts, router]
  );

  const updateCartItemQuantity = useCallback(
    async (cartId: string, itemId: string, quantity: number, version: number): Promise<boolean> => {
      if (mutatingRef.current) return false;
      mutatingRef.current = true;
      setCartError(null);
      setIsMutatingCart(true);
      const res = await clientApi<CovieCart>(`/me/carts/${cartId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'If-Match': `"v${version}"` },
        body: { quantity },
      });
      setIsMutatingCart(false);
      mutatingRef.current = false;
      if (!res.ok) {
        const errText = res.error || 'Không thể cập nhật số lượng.';
        setCartError(errText);
        toast.error(errText);
        await refreshCarts();
        return false;
      }
      await refreshCarts();
      return true;
    },
    [refreshCarts]
  );

  const removeCartItem = useCallback(
    async (cartId: string, itemId: string, version: number): Promise<boolean> => {
      if (mutatingRef.current) return false;
      mutatingRef.current = true;
      setCartError(null);
      setIsMutatingCart(true);
      const res = await clientApi(`/me/carts/${cartId}/items/${itemId}`, {
        method: 'DELETE',
        headers: { 'If-Match': `"v${version}"` },
      });
      setIsMutatingCart(false);
      mutatingRef.current = false;
      if (!res.ok) {
        const errText = res.error || 'Không thể xóa sản phẩm khỏi giỏ.';
        setCartError(errText);
        toast.error(errText);
        await refreshCarts();
        return false;
      }
      await refreshCarts();
      toast.success('Đã xóa sản phẩm khỏi giỏ hàng');
      return true;
    },
    [refreshCarts]
  );

  const logout = useCallback(async () => {
    await clientApi('/auth/logout', { method: 'POST' });
    setUser(null);
    setCarts([]);
    setMyMerchants([]);
    toast.success('Đã đăng xuất');
    router.push('/');
    router.refresh();
  }, [router]);

  const isAdmin = useMemo(() => {
    const roles = user?.globalRoles || user?.roles || [];
    return roles.includes('ADMIN');
  }, [user]);

  const totalCartItems = useMemo(
    () => carts.reduce((sum, c) => sum + (c.items?.reduce((s, i) => s + i.quantity, 0) || 0), 0),
    [carts]
  );

  const value = useMemo(
    () => ({
      user,
      isAdmin,
      myMerchants,
      isAuthLoading,
      carts,
      totalCartItems,
      isCartOpen,
      isMutatingCart,
      cartError,
      activeArea,
      selectedArea: activeArea.shortLabel,
      areaNotice,
      selectAreaPreset,
      setSelectedArea,
      setAreaNotice,
      openCart: () => setIsCartOpen(true),
      closeCart: () => setIsCartOpen(false),
      refreshSession,
      refreshCarts,
      addToCart,
      updateCartItemQuantity,
      removeCartItem,
      logout,
    }),
    [
      user,
      isAdmin,
      myMerchants,
      isAuthLoading,
      carts,
      totalCartItems,
      isCartOpen,
      isMutatingCart,
      cartError,
      activeArea,
      areaNotice,
      selectAreaPreset,
      setSelectedArea,
      refreshSession,
      refreshCarts,
      addToCart,
      updateCartItemQuantity,
      removeCartItem,
      logout,
    ]
  );

  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
}

export function useStorefront() {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error('useStorefront must be used inside StorefrontProvider');
  }
  return ctx;
}
