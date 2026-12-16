import { NextRequest, NextResponse } from 'next/server';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Redirect legacy preview locale prefixes (/gb, /en) cleanly to root CoVie routes
  if (pathname === '/gb' || pathname === '/en') {
    return NextResponse.redirect(new URL('/', request.url));
  }
  if (pathname.startsWith('/gb/') || pathname.startsWith('/en/')) {
    return NextResponse.redirect(new URL(pathname.slice(3), request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/gb', '/gb/:path*', '/en', '/en/:path*'],
};
