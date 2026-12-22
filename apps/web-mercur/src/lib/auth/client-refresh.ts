'use client';

let refreshPromise: Promise<boolean> | null = null;
const AUTH_CHANNEL = 'covie_auth_sync';
const AUTH_STORAGE_KEY = 'covie_auth_event';

export type AuthSyncEventType = 'login' | 'logout' | 'refreshed';

export interface AuthSyncMessage {
  type: AuthSyncEventType;
  at: number;
}

/**
 * Single-flight client session refresh through the same-origin Next.js SSR refresh bridge
 * (which holds access to `Path=/api/v1/auth` cookies and coordinates rotation in Redis).
 */
export async function refreshClientSession(options?: { passive?: boolean }): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  const query = options?.passive ? '?client=1&passive=1' : '?client=1';
  refreshPromise = (async () => {
    try {
      const res = await fetch(`/api/v1/auth/ssr-refresh${query}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return false;
      const body = (await res.json().catch(() => null)) as { refreshed?: boolean } | null;
      if (body?.refreshed) {
        broadcastAuthEvent('refreshed');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

/**
 * Non-secret cross-tab event notification (zero credentials, cookies, or tokens stored).
 */
export function broadcastAuthEvent(type: AuthSyncEventType): void {
  if (typeof window === 'undefined') return;
  const payload: AuthSyncMessage = { type, at: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(AUTH_CHANNEL);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // ignore channel errors in restricted contexts
  }
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function subscribeAuthEvents(onEvent: (event: AuthSyncMessage) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let channel: BroadcastChannel | null = null;
  const handlePayload = (raw: unknown) => {
    if (
      raw &&
      typeof raw === 'object' &&
      'type' in raw &&
      (raw.type === 'login' || raw.type === 'logout' || raw.type === 'refreshed')
    ) {
      onEvent(raw as AuthSyncMessage);
    }
  };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_CHANNEL);
      channel.onmessage = (event) => handlePayload(event.data);
    }
  } catch {
    channel = null;
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== AUTH_STORAGE_KEY || !event.newValue) return;
    try {
      handlePayload(JSON.parse(event.newValue));
    } catch {
      // ignore malformed storage event
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('storage', onStorage);
    try {
      channel?.close();
    } catch {
      // ignore
    }
  };
}
