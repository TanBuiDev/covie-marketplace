'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { clientApi, CovieCart, CovieMe } from '@/lib/covie-api';

interface StorefrontContextValue {
  user: CovieMe | null;
  isAuthLoading: boolean;
  carts: CovieCart[];
  totalCartItems: number;
  isCartOpen: boolean;
  isMutatingCart: boolean;
  cartError: string | null;
  selectedArea: string;
  areaNotice: string | null;
  setSelectedArea: (name: string) => void;
  setAreaNotice: (msg: string | null) => void;
  openCart: () => void;
  closeCart: () => void;
  refreshSession: () => Promise<void>;
  refreshCarts: () => Promise<void>;
  addToCart: (locationVariantId: string, quantity?: number, itemTitle?: string) => Promise<boolean>;
  updateCartItemQuantity: (cartId: string, itemId: string, quantity: number, version: number) => Promise<void>;
  removeCartItem: (cartId: string, itemId: string, version: number) => Promise<void>;
  logout: () => Promise<void>;
}

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

export function StorefrontProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<CovieMe | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [carts, setCarts] = useState<CovieCart[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMutatingCart, setIsMutatingCart] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [selectedArea, setSelectedArea] = useState('TP. Hồ Chí Minh');
  const [areaNotice, setAreaNotice] = useState<string | null>(null);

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

  const refreshSession = useCallback(async () => {
    setIsAuthLoading(true);
    try {
      const res = await fetch('/api/session', { credentials: 'include', cache: 'no-store' });
      const data = (await res.json().catch(() => ({ user: null }))) as { user: CovieMe | null };
      if (data?.user) {
        setUser(data.user);
        await refreshCarts();
      } else {
        setUser(null);
        setCarts([]);
      }
    } catch {
      setUser(null);
      setCarts([]);
    }
    setIsAuthLoading(false);
  }, [refreshCarts]);

  useEffect(() => {
    let active = true;
    fetch('/api/session', { credentials: 'include', cache: 'no-store' })
      .then((res) => res.json().catch(() => ({ user: null })))
      .then(async (data: { user: CovieMe | null }) => {
        if (!active) return;
        if (data?.user) {
          setUser(data.user);
          await refreshCarts();
        } else {
          setUser(null);
          setCarts([]);
        }
        if (active) setIsAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setCarts([]);
        setIsAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshCarts]);

  const addToCart = useCallback(
    async (locationVariantId: string, quantity = 1, itemTitle?: string): Promise<boolean> => {
      if (!locationVariantId) {
        toast.error('Mặt hàng này hiện chưa mở bán tại khu vực của bạn.');
        return false;
      }

      setCartError(null);
      setIsMutatingCart(true);
      const res = await clientApi<CovieCart>('/me/carts/items', {
        method: 'POST',
        body: { locationVariantId, quantity },
      });
      setIsMutatingCart(false);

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
    async (cartId: string, itemId: string, quantity: number, version: number) => {
      setCartError(null);
      setIsMutatingCart(true);
      const res = await clientApi<CovieCart>(`/me/carts/${cartId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'If-Match': `"v${version}"` },
        body: { quantity },
      });
      setIsMutatingCart(false);
      if (!res.ok) {
        const errText = res.error || 'Không thể cập nhật số lượng.';
        setCartError(errText);
        toast.error(errText);
        return;
      }
      await refreshCarts();
    },
    [refreshCarts]
  );

  const removeCartItem = useCallback(
    async (cartId: string, itemId: string, version: number) => {
      setCartError(null);
      setIsMutatingCart(true);
      const res = await clientApi(`/me/carts/${cartId}/items/${itemId}`, {
        method: 'DELETE',
        headers: { 'If-Match': `"v${version}"` },
      });
      setIsMutatingCart(false);
      if (!res.ok) {
        const errText = res.error || 'Không thể xóa sản phẩm khỏi giỏ.';
        setCartError(errText);
        toast.error(errText);
        return;
      }
      await refreshCarts();
      toast.success('Đã xóa sản phẩm khỏi giỏ hàng');
    },
    [refreshCarts]
  );

  const logout = useCallback(async () => {
    await clientApi('/auth/logout', { method: 'POST' });
    setUser(null);
    setCarts([]);
    toast.success('Đã đăng xuất');
    router.push('/');
    router.refresh();
  }, [router]);

  const totalCartItems = useMemo(
    () => carts.reduce((sum, c) => sum + (c.items?.reduce((s, i) => s + i.quantity, 0) || 0), 0),
    [carts]
  );

  const value = useMemo(
    () => ({
      user,
      isAuthLoading,
      carts,
      totalCartItems,
      isCartOpen,
      isMutatingCart,
      cartError,
      selectedArea,
      areaNotice,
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
      isAuthLoading,
      carts,
      totalCartItems,
      isCartOpen,
      isMutatingCart,
      cartError,
      selectedArea,
      areaNotice,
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
