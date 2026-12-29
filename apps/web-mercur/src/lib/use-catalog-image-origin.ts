'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const browserOrigin = () => typeof window === 'undefined' ? undefined : window.location.origin;
const serverOrigin = () => undefined;

/** Match only relative API paths during SSR; absolute links become eligible
 * after hydration if their origin is the actual current storefront origin.
 * The server and initial hydration snapshot are deliberately identical. */
export function useCatalogImageOrigin(): string | undefined {
  return useSyncExternalStore(subscribe, browserOrigin, serverOrigin);
}
