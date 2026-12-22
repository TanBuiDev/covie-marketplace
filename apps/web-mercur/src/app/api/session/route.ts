import { NextRequest, NextResponse } from 'next/server';

const INTERNAL_API =
  process.env.COVIE_API_INTERNAL_URL ||
  process.env.API_INTERNAL_BASE_URL ||
  'http://127.0.0.1:8081';

/**
 * Clean session probe against CoVie's `/api/v1/me`.
 * - Returns HTTP 200 `{ user, status: 'authenticated' }` when valid.
 * - Returns HTTP 200 `{ user: null, status: 'unauthenticated' }` when unauthenticated (no noisy 401 console error for guests).
 * - Returns HTTP 503 `{ user: null, status: 'unavailable' }` on backend 5xx/network failure so the client preserves current UI state.
 */
export async function GET(request: NextRequest) {
  const cookie = request.headers.get('cookie') || '';
  if (!cookie) {
    return NextResponse.json({ user: null, status: 'unauthenticated' }, { status: 200 });
  }
  try {
    const res = await fetch(`${INTERNAL_API}/api/v1/me`, {
      headers: { Accept: 'application/json', cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({ user: null, status: 'unauthenticated' }, { status: 200 });
    }
    if (!res.ok) {
      return NextResponse.json({ user: null, status: 'unavailable' }, { status: 503 });
    }
    const user = await res.json();
    return NextResponse.json({ user, status: 'authenticated' }, { status: 200 });
  } catch {
    return NextResponse.json({ user: null, status: 'unavailable' }, { status: 503 });
  }
}
