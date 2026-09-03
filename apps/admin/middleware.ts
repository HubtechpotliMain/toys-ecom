import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Routes reachable without a session.
 *
 * Invitation acceptance and password reset MUST be here: the person following
 * one of those links has no session by definition, and bouncing them to /login
 * strands them with a link they can never use.
 */
const PUBLIC_PATHS = ['/login', '/setup', '/accept-invitation', '/forgot-password', '/reset-password'];

/**
 * Of those, the ones a SIGNED-IN admin should still be allowed to open.
 * Bouncing an authenticated user away from an invitation or reset link would
 * break the flow for anyone who happens to be signed in on that browser.
 */
const ALWAYS_ACCESSIBLE = ['/setup', '/accept-invitation', '/forgot-password', '/reset-password'];
const PRESENCE_COOKIE = 'admin_presence';
const LEGACY_SESSION_COOKIE = 'admin_session';
const REFRESH_COOKIE = 'admin_refresh_token';

function clearPresenceCookies(res: NextResponse) {
  res.cookies.set(PRESENCE_COOKIE, '', { path: '/', maxAge: 0 });
  res.cookies.set(LEGACY_SESSION_COOKIE, '', { path: '/', maxAge: 0 });
}

export function middleware(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const presence =
    request.cookies.get(PRESENCE_COOKIE)?.value ||
    request.cookies.get(LEGACY_SESSION_COOKIE)?.value;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  // These are always rendered as-is, signed in or not — see ALWAYS_ACCESSIBLE.
  if (ALWAYS_ACCESSIBLE.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  if (isPublic) {
    // The app itself has decided this session is dead and sent the user here
    // to sign in again. Middleware cannot verify a refresh token — it can only
    // see that the COOKIE still exists — so without this check the presence of
    // an expired-but-not-yet-deleted admin_refresh_token bounced every such
    // arrival straight back to /dashboard, which re-detected the dead session
    // and sent them here again. That is the loop behind:
    //
    //   Session Expired → [Sign In] → /dashboard?reason=session_expired
    //
    // Signing in overwrites the stale refresh cookie, so it is deliberately
    // NOT deleted here — deleting it would also delete the FRESH one if this
    // middleware ran again (a prefetch, a reload) after a successful login on
    // this very URL. Only the presence hint is cleared.
    //
    // Gated on `reason` alone, not on the presence of `redirect`: a signed-in
    // admin following a stale /login?redirect=… link should still be bounced
    // to the dashboard rather than dumped on a sign-in form.
    if (searchParams.get('reason') === 'session_expired') {
      const res = NextResponse.next();
      clearPresenceCookies(res);
      return res;
    }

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
