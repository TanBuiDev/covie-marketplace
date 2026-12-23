'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clientApi } from '@/lib/covie-api';
import { broadcastAuthEvent } from '@/lib/auth/client-refresh';

type State = 'idle' | 'pending' | 'unconfirmed';

/** The logout endpoint revokes the session, clears both HttpOnly cookies and returns 204. */
export function useConfirmedLogout(destination: '/' | '/login', onConfirmed?: () => void) {
  const [state, setState] = useState<State>('idle');
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
  }, []);

  const logout = useCallback(async () => {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setState('pending');
    // Bound the whole operation, including waiting for a fresh CSRF token.
    let timer: number | undefined;
    const deadline = new Promise<boolean>((resolve) => {
      timer = window.setTimeout(() => { controller.abort(); resolve(false); }, 15_000);
    });
    try {
      const confirmed = await Promise.race([
        clientApi('/auth/logout', { method: 'POST', signal: controller.signal })
          .then((r) => r.ok && r.status === 204),
        deadline,
      ]);
      if (current.current !== controller) return;
      if (!confirmed) { setState('unconfirmed'); return; }
      broadcastAuthEvent('logout');
      try { onConfirmed?.(); }
      finally {
        // Drop this document and its private router/component caches after confirmed logout.
        window.location.replace(destination);
      }
    } catch {
      if (current.current === controller) setState('unconfirmed');
    } finally {
      window.clearTimeout(timer);
      if (current.current === controller) current.current = null;
    }
  }, [destination, onConfirmed]);

  const guard = state === 'idle' ? null : (
    <main className="grid min-h-svh place-items-center bg-neutral-100 p-6 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100" data-testid="logout-guard">
      <section className="w-full max-w-md rounded-lg border bg-white p-6 dark:bg-neutral-900" aria-labelledby="logout-title">
        <h1 id="logout-title" className="text-lg font-semibold" role="status">
          {state === 'pending' ? 'Đang đăng xuất…' : 'Chưa xác nhận được đăng xuất'}
        </h1>
        {state === 'unconfirmed' && <>
          <p className="my-3 text-sm">Nội dung tài khoản đã được ẩn trong tab này, nhưng phiên có thể vẫn còn hoạt động. Hãy thử lại trước khi rời máy dùng chung.</p>
          <button type="button" autoFocus className="rounded border px-3 py-2 font-medium" onClick={() => void logout()}>Thử đăng xuất lại</button>
        </>}
      </section>
    </main>
  );
  return { logout, guard };
}
