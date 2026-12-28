/** Bounded idempotent public reads. No mutation, auth refresh, persistent data
 * cache, price fallback or scope changes are performed here. */
export type CatalogReadFailure = {
  status: number;
  kind: 'rate-limit' | 'not-found' | 'unavailable' | 'malformed';
  retryAt?: number;
};
export type CatalogReadResult<T> = { ok: true; data: T } | { ok: false; failure: CatalogReadFailure };

const MAX_AUTO_WAIT_MS = 1500;
const DEFAULT_RATE_LIMIT_WAIT_MS = 5000;

export function retryAfterAt(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const raw = value.trim();
  if (/^\d+$/.test(raw)) {
    const seconds = Number(raw);
    // Never wrap an unreasonably large server wait into an immediate request.
    return Number.isSafeInteger(seconds) && seconds <= (Number.MAX_SAFE_INTEGER - now) / 1000
      ? now + seconds * 1000 : Number.MAX_SAFE_INTEGER;
  }
  if (!/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(raw)) return undefined;
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(now, date) : undefined;
}

export function readFailure(status: number, header: string | null = null, now = Date.now()): CatalogReadFailure {
  const retryAt = retryAfterAt(header, now) ?? (status === 429 ? now + DEFAULT_RATE_LIMIT_WAIT_MS : undefined);
  return { status, kind: status === 429 ? 'rate-limit' : status === 404 ? 'not-found' : 'unavailable', retryAt };
}
export const malformedRead: CatalogReadFailure = { status: 200, kind: 'malformed' };

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise(resolve => {
    const end = () => { clearTimeout(timer); signal?.removeEventListener('abort', end); resolve(); };
    const timer = setTimeout(end, ms);
    signal?.addEventListener('abort', end, { once: true });
  });
}

/** At most two attempts. Respect the full Retry-After, never truncate a long
 * cooldown into a short retry. 429 without a valid header is manual only. */
export async function fetchPublicRead<T>(
  request: () => Promise<Response>,
  retry = false,
  signal?: AbortSignal,
): Promise<CatalogReadResult<T>> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let response: Response;
    try {
      response = await request();
    } catch {
      if (!retry || attempt || signal?.aborted) return { ok: false, failure: readFailure(0) };
      await wait(250 + Math.random() * 150, signal);
      if (signal?.aborted) return { ok: false, failure: readFailure(0) };
      continue;
    }
    if (response.ok) {
      try { return { ok: true, data: await response.json() as T }; }
      catch { return { ok: false, failure: malformedRead }; }
    }
    const header = response.headers.get('Retry-After');
    const now = Date.now(), failure = readFailure(response.status, header, now);
    const specifiedAt = retryAfterAt(header, now);
    const transient = [500, 502, 503, 504].includes(response.status);
    const delay = specifiedAt === undefined
      ? transient && !header ? 250 : Infinity
      : Math.max(0, specifiedAt - now);
    if (!retry || attempt || signal?.aborted || (!transient && response.status !== 429) || delay > MAX_AUTO_WAIT_MS - 150) {
      await response.body?.cancel().catch(() => undefined);
      return { ok: false, failure };
    }
    // Drain the error body before retrying, avoiding duplicate open connections.
    await response.body?.cancel().catch(() => undefined);
    await wait(delay + 50 + Math.random() * 100, signal);
    if (signal?.aborted) return { ok: false, failure };
  }
  return { ok: false, failure: readFailure(0) };
}
