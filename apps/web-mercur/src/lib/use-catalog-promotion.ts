'use client';

import { useMemo, useSyncExternalStore } from 'react';
import type { CovieItemPromotion, CovieMoney } from './covie-api';
import { validatePromotion } from './catalog-promotion';

type TimerEntry = { deadline: number; end: number };
const subscribers = new Map<() => void, TimerEntry>();
let timer: ReturnType<typeof setTimeout> | undefined;

// One timer for the entire client, subscribed only for active quotes.
function schedule() {
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
  if (!subscribers.size) {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', check);
    return;
  }
  document.addEventListener('visibilitychange', check);
  let next = Infinity;
  const now = performance.now(), wallNow = Date.now();
  for (const due of subscribers.values()) next = Math.min(next, due.deadline - now, due.end - wallNow);
  timer = setTimeout(check, Math.min(2147483647, Math.max(1, next)));
}
function check() {
  const now = performance.now(), wallNow = Date.now();
  for (const [notify, entry] of subscribers) {
    if (entry.deadline <= now || entry.end <= wallNow) {
      subscribers.delete(notify);
      notify();
    }
  }
  schedule();
}

function createClock(end: number, evaluatedAt: number) {
  // Initialization is pure for SSR/hydration. Start the monotonic clock only
  // when React subscribes on the client, rather than reading time during render.
  let deadline: number | undefined;
  const getSnapshot = () => !!end && Date.now() < end &&
    (deadline === undefined || performance.now() < deadline);
  const getServerSnapshot = () => !!end;
  const subscribe = (notify: () => void) => {
    if (!end) return () => {};
    if (deadline === undefined) {
      deadline = performance.now() + Math.max(0, end - Math.max(evaluatedAt, Date.now()));
    }
    if (!getSnapshot()) return () => {};
    subscribers.set(notify, { deadline, end });
    schedule();
    return () => { subscribers.delete(notify); schedule(); };
  };
  return { getSnapshot, getServerSnapshot, subscribe };
}

export function useCatalogPromotion(quote: CovieItemPromotion | null | undefined, base?: CovieMoney | null) {
  const validated = validatePromotion(quote, base);
  const end = validated?.end ?? 0;
  const evaluatedAt = validated?.evaluated ?? 0;
  const clock = useMemo(() => createClock(end, evaluatedAt), [end, evaluatedAt]);
  const active = useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getServerSnapshot);
  return active ? validated : null;
}
