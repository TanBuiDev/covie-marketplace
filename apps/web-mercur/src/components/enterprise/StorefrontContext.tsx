'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useConfirmedLogout } from '@/components/auth/useConfirmedLogout';
import { toast } from '@/lib/notifications';
import { clientApi, CovieCart, CovieMe, CovieMerchantSummary } from '@/lib/covie-api';
import {
  refreshClientSession,
  subscribeAuthEvents,
} from '@/lib/auth/client-refresh';
import {
  COVIE_AREA_COOKIE,
  CovieAreaPreset,
  areaFallbackNotice,
  isPublicBrowseScope,
  resolveAreaPreset,
} from '@/lib/covie-areas';

interface StorefrontContextValue {
  user: CovieMe | null;
  isAdmin: boolean;
  myMerchants: CovieMerchantSummary[];
  isAuthLoading: boolean;
  carts: CovieCart[];
  totalCartItems: number;
  cartSelectedIds: string[] | null;
  setCartSelectedIds: (ids: string[] | null) => void;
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
  favoritedItemIds: ReadonlySet<string>;
  isItemFavorited: (itemId: string) => boolean;
  ensureFavoriteHydrated: (itemId: string) => void;
  toggleFavorite: (itemId: string, itemTitle?: string) => Promise<boolean>;
  removeFavorite: (itemId: string, itemTitle?: string) => Promise<boolean>;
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
  const [areaNotice, setAreaNotice] = useState<string | null>(() => areaFallbackNotice(resolveAreaPreset(initialAreaId)));

  // Guard against rapid double-click creating duplicate mutations
  const mutatingRef = useRef(false);
  const [favState, setFavState] = useState<{ ownerId: string | null; ids: Set<string> }>(() => ({
    ownerId: null,
    ids: new Set(),
  }));
  const hydratedOwnerRef = useRef<string | null>(null);
  const hydratedFavIdsRef = useRef<Set<string>>(new Set());
  const pendingFavIdsRef = useRef<Set<string>>(new Set());
  const favFlushScheduledRef = useRef(false);

  const currentUserId = user?.id || user?.userId || null;
  const [selection,setSelection]=useState<{owner:string|null;ids:string[]|null}>({owner:null,ids:null});
  const cartSelectedIds=selection.owner===currentUserId?selection.ids:null;
  const setCartSelectedIds=useCallback((ids:string[]|null)=>setSelection({owner:currentUserId,ids}),[currentUserId]);
  const favoritedItemIds = useMemo(
    () => (favState.ownerId === currentUserId && currentUserId ? favState.ids : new Set<string>()),
    [favState, currentUserId]
  );

  const flushPendingFavorites = useCallback(async () => {
    favFlushScheduledRef.current = false;
    if (!currentUserId || pendingFavIdsRef.current.size === 0) return;
    const batchAll = Array.from(pendingFavIdsRef.current);
    pendingFavIdsRef.current.clear();

    for (let i = 0; i < batchAll.length; i += 100) {
      const chunk = batchAll.slice(i, i + 100);
      const res = await clientApi<{ favoritedItemIds?: string[] }>('/me/favorites/items/status', {
        method: 'POST',
        body: { itemIds: chunk },
      });
      if (res.ok && Array.isArray(res.data?.favoritedItemIds)) {
        setFavState((prev) => {
          const next = new Set(prev.ownerId === currentUserId ? prev.ids : []);
          for (const id of chunk) next.delete(id);
          for (const id of res.data!.favoritedItemIds!) next.add(id);
          return { ownerId: currentUserId, ids: next };
        });
      }
    }
  }, [currentUserId]);

  const ensureFavoriteHydrated = useCallback(
    (itemId: string) => {
      if (!currentUserId || !itemId) return;
      if (hydratedOwnerRef.current !== currentUserId) {
        hydratedOwnerRef.current = currentUserId;
        hydratedFavIdsRef.current.clear();
        pendingFavIdsRef.current.clear();
      }
      if (hydratedFavIdsRef.current.has(itemId)) return;
      hydratedFavIdsRef.current.add(itemId);
      pendingFavIdsRef.current.add(itemId);
      if (!favFlushScheduledRef.current) {
        favFlushScheduledRef.current = true;
        queueMicrotask(() => {
          void flushPendingFavorites();
        });
      }
    },
    [currentUserId, flushPendingFavorites]
  );

  const isItemFavorited = useCallback(
    (itemId: string) => favoritedItemIds.has(itemId),
    [favoritedItemIds]
  );

  const removeFavorite = useCallback(
    async (itemId: string, itemTitle?: string): Promise<boolean> => {
      if (!currentUserId) return false;
      hydratedFavIdsRef.current.add(itemId);
      const res = await clientApi(`/me/favorites/items/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        toast.error(res.error || 'Không thể bỏ khỏi danh sách yêu thích.');
        return false;
      }
      setFavState((prev) => {
        const next = new Set(prev.ownerId === currentUserId ? prev.ids : []);
        next.delete(itemId);
        return { ownerId: currentUserId, ids: next };
      });
      toast.success(itemTitle ? `Đã bỏ yêu thích “${itemTitle}”` : 'Đã bỏ khỏi yêu thích');
      return true;
    },
    [currentUserId]
  );

  const toggleFavorite = useCallback(
    async (itemId: string, itemTitle?: string): Promise<boolean> => {
      if (!currentUserId) {
        const nextUrl = encodeURIComponent(pathname || '/');
        toast.info('Vui lòng đăng nhập để lưu sản phẩm yêu thích.', {
          action: {
            label: 'Đăng nhập',
            onClick: () => router.push(`/login?returnTo=${nextUrl}`),
          },
        });
        return false;
      }
      const currentlyFav = favoritedItemIds.has(itemId);
      hydratedFavIdsRef.current.add(itemId);
      if (currentlyFav) {
        await removeFavorite(itemId, itemTitle);
        return false;
      }

      const res = await clientApi(`/me/favorites/items/${encodeURIComponent(itemId)}`, {
        method: 'PUT',
      });
      if (!res.ok) {
        toast.error(res.error || 'Không thể lưu vào danh sách yêu thích.');
        return false;
      }
      setFavState((prev) => {
        const next = new Set(prev.ownerId === currentUserId ? prev.ids : []);
        next.add(itemId);
        return { ownerId: currentUserId, ids: next };
      });
      toast.success(itemTitle ? `Đã thêm “${itemTitle}” vào yêu thích` : 'Đã thêm vào yêu thích');
      return true;
    },
    [currentUserId, favoritedItemIds, pathname, removeFavorite, router]
  );

  const selectAreaPreset = useCallback(
    (idOrLabel: string, customNotice?: string | null) => {
      const preset = resolveAreaPreset(idOrLabel);
      setActiveArea(preset);
      if (typeof document !== 'undefined') {
        // Clearing the filter restores the anonymous public catalogue; do not
        // persist a false geographic location or a stale scoped cursor.
        document.cookie = isPublicBrowseScope(preset)
          ? `${COVIE_AREA_COOKIE}=; path=/; max-age=0; SameSite=Lax`
          : `${COVIE_AREA_COOKIE}=${encodeURIComponent(preset.id)}; path=/; max-age=2592000; SameSite=Lax`;
      }
      setAreaNotice(customNotice !== undefined ? customNotice : areaFallbackNotice(preset));
      const url = new URL(window.location.href);
      if (url.pathname.startsWith('/categories') && (url.searchParams.has('cursor') || url.searchParams.has('page') || url.searchParams.has('discoveryAsOf'))) {
        url.searchParams.delete('cursor');
        url.searchParams.delete('page');
        url.searchParams.delete('discoveryAsOf');
        router.replace(url.pathname + url.search);
      } else {
        router.refresh();
      }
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
      const probe = async () => {
        const res = await fetch('/api/session', { credentials: 'include', cache: 'no-store' });
        const data = (await res.json().catch(() => ({ user: null }))) as {
          user: CovieMe | null;
          status?: string;
        };
        return { httpStatus: res.status, data };
      };

      let result = await probe();
      if (!result.data?.user && result.data?.status === 'unauthenticated') {
        const recovered = await refreshClientSession({ passive: true });
        if (recovered) {
          result = await probe();
        }
      }

      if (result.data?.user) {
        setUser(result.data.user);
        await Promise.all([refreshCarts(), refreshMerchants()]);
      } else if (result.httpStatus === 503 || result.data?.status === 'unavailable') {
        // Temporary backend outage: preserve existing session state instead of forcing fake logout.
      } else {
        setUser(null);
        setCarts([]);
        setMyMerchants([]);
      }
    } catch {
      // Transient network interruption: keep current state intact.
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
    const init = async () => {
      try {
        const probe = async () => {
          const res = await fetch('/api/session', { credentials: 'include', cache: 'no-store' });
          const data = (await res.json().catch(() => ({ user: null }))) as {
            user: CovieMe | null;
            status?: string;
          };
          return { httpStatus: res.status, data };
        };
        let result = await probe();
        if (!active) return;
        if (!result.data?.user && result.data?.status === 'unauthenticated') {
          const recovered = await refreshClientSession({ passive: true });
          if (recovered && active) {
            result = await probe();
          }
        }
        if (!active) return;
        if (result.data?.user) {
          setUser(result.data.user);
          await Promise.all([refreshCarts(), refreshMerchants()]);
        } else if (result.httpStatus === 503 || result.data?.status === 'unavailable') {
          // Transient backend outage: do not clear client state.
        } else {
          setUser(null);
          setCarts([]);
          setMyMerchants([]);
        }
      } catch {
        // Keep existing state on network error.
      } finally {
        if (active) setIsAuthLoading(false);
      }
    };
    init();
    const unsubscribe = subscribeAuthEvents((evt) => {
      if (!active) return;
      if (evt.type === 'logout') {
        setUser(null);
        setCarts([]);
        setMyMerchants([]);
        setIsCartOpen(false);
      } else if (evt.type === 'login' || evt.type === 'refreshed') {
        refreshSession();
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshCarts, refreshMerchants, refreshSession]);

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
            onClick: () => {setIsCartOpen(false);router.push(`/login?next=${nextUrl}`);},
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

  const { logout, guard } = useConfirmedLogout('/');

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
      cartSelectedIds,
      setCartSelectedIds,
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
      favoritedItemIds,
      isItemFavorited,
      ensureFavoriteHydrated,
      toggleFavorite,
      removeFavorite,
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
      cartSelectedIds,
      setCartSelectedIds,
      isCartOpen,
      isMutatingCart,
      cartError,
      activeArea,
      areaNotice,
      selectAreaPreset,
      setSelectedArea,
      favoritedItemIds,
      isItemFavorited,
      ensureFavoriteHydrated,
      toggleFavorite,
      removeFavorite,
      refreshSession,
      refreshCarts,
      addToCart,
      updateCartItemQuantity,
      removeCartItem,
      logout,
    ]
  );

  if (guard) return guard;
  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
}

export function useStorefront() {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error('useStorefront must be used inside StorefrontProvider');
  }
  return ctx;
}
