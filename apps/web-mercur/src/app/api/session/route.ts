import { NextRequest, NextResponse } from 'next/server';

const INTERNAL_API = process.env.COVIE_API_INTERNAL_URL || 'http://127.0.0.1:8081';

/**
 * Clean session probe that checks CoVie's real /api/v1/me endpoint server-side
 * and returns HTTP 200 `{ user: null }` for anonymous visitors (zero noisy 401
 * console errors in DevTools while preserving strict HttpOnly cookie auth).
 */
export async function GET(request: NextRequest) {
  const cookie = request.headers.get('cookie') || '';
  if (!cookie) {
    return NextResponse.json({ user: null }, { status: 200 });
  }
  try {
    const res = await fetch(`${INTERNAL_API}/api/v1/me`, {
      headers: { Accept: 'application/json', cookie },
      cache: 'no-store',
    });
    if (!res.ok) {
      return NextResponse.json({ user: null }, { status: 200 });
    }
    const user = await res.json();
    return NextResponse.json({ user }, { status: 200 });
  } catch {
    return NextResponse.json({ user: null }, { status: 200 });
  }
}
