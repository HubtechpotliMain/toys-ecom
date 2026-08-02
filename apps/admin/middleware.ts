import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_PATHS = ['/login'];
const PRESENCE_COOKIE = 'admin_presence';
const LEGACY_SESSION_COOKIE = 'admin_session';

function clearPresenceCookies(res: NextResponse) {
  res.cookies.set(PRESENCE_COOKIE, '', { path: '/', maxAge: 0 });
  res.cookies.set(LEGACY_SESSION_COOKIE, '', { path: '/', maxAge: 0 });
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const refresh = request.cookies.get('admin_refresh_token')?.value;
  const presence =
    request.cookies.get(PRESENCE_COOKIE)?.value ||
    request.cookies.get(LEGACY_SESSION_COOKIE)?.value;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (isPublic) {
    // Only bounce away from login when a REAL refresh session exists.
    if (refresh) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    // Stale presence-only cookie must not trap users in a login↔dashboard loop.
    if (presence) {
      const res = NextResponse.next();
      clearPresenceCookies(res);
      return res;
    }
    return NextResponse.next();
  }

  if (!refresh && !presence) {
    const loginUrl = new URL('/login', request.url);
    const redirectTarget = `${pathname}${search}`;
    loginUrl.searchParams.set('redirect', redirectTarget);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api).*)'],
};
