import { NextRequest, NextResponse } from 'next/server';

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Redirect legacy preview locale prefixes (/gb, /en) cleanly to root CoVie routes
  if (pathname === '/gb' || pathname === '/en') {
    return NextResponse.redirect(new URL('/', request.url));
  }
  if (pathname.startsWith('/gb/') || pathname.startsWith('/en/')) {
    return NextResponse.redirect(new URL(pathname.slice(3), request.url));
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-covie-pathname', `${pathname}${search || ''}`);
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    '/gb',
    '/gb/:path*',
    '/en',
    '/en/:path*',
    '/admin/:path*',
    '/seller/:path*',
    '/account/:path*',
    '/me/:path*',
    '/messages',
  ],
};
