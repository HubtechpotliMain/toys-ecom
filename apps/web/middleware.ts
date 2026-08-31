import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const GUEST_ID_COOKIE = 'guest_id';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasToken = request.cookies.has('access_token') || request.cookies.has('refresh_token');

  // Next.js Server Actions POST to the current page URL carrying a `Next-Action`
  // header — that request must reach the action handler untouched. A page-level
  // redirect here (e.g. a stale/about-to-expire token cookie still present while
  // the OTP form on /login is mid-submit) would intercept that POST and hand the
  // client a redirect response instead of the action's result, which the
  // Server Actions runtime can't interpret — surfacing as a confusing
  // "Failed to find Server Action" / 404 rather than the real "session state
  // changed under you" case it actually is. Let every Server Action call
  // through regardless of the redirect rules below; the action itself (and
  // RequireAuth/page-level auth checks) are the correct place to decide what
  // an authenticated-but-on-/login submission should do.
  if (request.headers.has('next-action')) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/account') && !hasToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // If already logged in, redirect away from auth pages
  if ((pathname === '/login' || pathname === '/register') && hasToken) {
    const redirectUrl = request.nextUrl.searchParams.get('redirect') || '/account';
    return NextResponse.redirect(new URL(redirectUrl, request.url));
  }

  // Forwarded as `x-pathname` so Server Components (SiteChrome in particular)
  // can tell the homepage apart from every other page without each of the
  // four route-group layouts needing its own copy of this logic — the App
  // Router gives Server Components no other way to read the current path.
  // Used to confine the full yellow discovery block (desktop "ALL
  // CATEGORIES" bar + mobile category/age/price/brand tile grid) to the
  // homepage, where it aids discovery, instead of repeating it on every
  // category/product/cart/account page as a wall of yellow.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', pathname);
  const requestInit = { request: { headers: requestHeaders } };

  // Assign a guest_id before the request reaches any Server Component.
  // `cookies().set()` is only valid inside a Server Action or Route Handler —
  // apps/web/lib/auth-server.ts's ensureGuestId() was calling it from plain
  // page/generateMetadata renders, which the App Router disallows. Confirmed
  // live: any request without a pre-existing guest_id cookie (i.e. every
  // first-time visitor, including crawlers — Googlebot doesn't carry session
  // cookies) rendered every /products/[slug] page as "Product Not Found"
  // with HTTP 200 and index,follow robots — a soft-404 blocking indexing of
  // the entire product catalog. Middleware is the correct place to set this:
  // it can write cookies, and — per Next.js's documented pattern — mutating
  // `request.cookies` before `NextResponse.next({ request })` makes the new
  // cookie visible to the Server Component tree for this same request too.
  if (!request.cookies.get(GUEST_ID_COOKIE)) {
    const guestId = `guest_${crypto.randomUUID()}`;
    request.cookies.set(GUEST_ID_COOKIE, guestId);
    const response = NextResponse.next(requestInit);
    response.cookies.set(GUEST_ID_COOKIE, guestId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    return response;
  }

  return NextResponse.next(requestInit);
}

export const config = {
  // Runs on every route except static assets and API calls, so guest_id is
  // always present before a Server Component tries to read it. Excludes
  // /_next/, common static file extensions, and /api/ to avoid needless
  // middleware invocations on assets.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js)$|api/).*)'],
};
