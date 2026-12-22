'use client';

import { useEffect, useState } from 'react';
import { clientApi, type ClientApiResult } from '@/lib/covie-api';

/** Component-local GET: no browser storage or private response cache across accounts or revisits. */
export function useAdminRead<T>(path: string, revision: number) {
  const [settled, setSettled] = useState<{
    path: string; revision: number; result: ClientApiResult<T>;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    clientApi<T>(path, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setSettled({ path, revision, result });
    });
    return () => controller.abort();
  }, [path, revision]);

  // Never show another filter or revision while its successor is in flight.
  return settled?.path === path && settled.revision === revision ? settled.result : null;
}
