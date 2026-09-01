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
  // Static assets must be excluded by EXTENSION, not just by the `_next/`
  // prefix. Anything under public/ (logo.png, favicon.png, the login artwork)
  // otherwise matched this middleware, failed the `refresh || presence` check
  // for a signed-out visitor and was 302'd to /login — so the request for
  // /logo.png came back as login HTML with `content-type: text/html` and the
  // browser rendered a broken image on the sign-in screen itself. The login
  // background only escaped this by accident, because its URLs happen to start
  // with /login and so matched PUBLIC_PATHS.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|woff|woff2|ttf|txt|xml|json)$).*)',
  ],
};
