import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { safeRedirectPath } from './lib/safe-redirect';

const APEX_HOST = 'khilonajunction.com';
const GUEST_ID_COOKIE = 'guest_id';
const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';
/**
 * Readable-by-JS hint that a session exists. The real tokens are HttpOnly, so
 * client code cannot tell a guest from a signed-in shopper without asking the
 * API — and it did, on every page: `/users/me` returned 401 for every guest
 * view (confirmed live). The hint lets `useAuth` skip that call. It carries
 * no secret and grants nothing; the API still decides on the real cookies.
 */
const AUTH_HINT_COOKIE = 'kj_auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

/** Public catalogue routes whose slugs are canonical in lowercase. */
const CANONICAL_CASE_PATHS = /^\/(products|categories|brands|collections|blog|explore|policies|pages)\/./;

const CATEGORY_PATH = /^\/categories\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/;
/** Query parameters that never change what a category page renders: ad and
 *  campaign click IDs, and the App Router's own `_rsc` cache-buster. */
const NON_RENDERING_PARAM = /^(utm_[a-z_]+|gclid|gbraid|wbraid|fbclid|msclkid|ttclid|srsltid|_rsc)$/i;
const FILTERED_CATEGORY_PREFIX = '/category-filtered';

/**
 * The on-demand route for a category or subcategory URL that carries a filter,
 * sort or page parameter, or null when the request has none.
 *
 * `/categories/{slug}` itself is an ISR page that never reads the query
 * string, so it is cached and is what shoppers and crawlers normally get. A
 * request whose query changes what is rendered is rewritten to
 * /category-filtered/..., which reads the query and renders on demand; see
 * app/(shop)/categories/[slug]/page.tsx. The public URL does not change.
 *
 * It has to be this way round. Rewriting the query-less request to a cached
 * copy does not work: Next matches the rewritten request's original path
 * against the cached route's pattern, so it is never treated as cacheable.
 */
export function filteredCategoryPath(url: NextRequest['nextUrl']): string | null {
  const match = CATEGORY_PATH.exec(url.pathname);
  if (!match) return null;
  let rendering = false;
  for (const key of url.searchParams.keys()) {
    if (!NON_RENDERING_PARAM.test(key)) {
      rendering = true;
      break;
    }
  }
  if (!rendering) return null;
  return match[2]
    ? `${FILTERED_CATEGORY_PREFIX}/${match[1]}/${match[2]}`
    : `${FILTERED_CATEGORY_PREFIX}/${match[1]}`;
}

type RefreshedTokens = { accessToken: string; refreshToken: string; expiresIn: number; refreshTtlMs: number };

/**
 * Server-side silent refresh for document navigations.
 *
 * Server Components read the access-token cookie directly (lib/auth-server.ts)
 * and call the API server-side, bypassing the /api/proxy route that handles
 * refresh for client fetches. The access cookie lives 15 minutes, so on any
 * hard navigation after that — a page refresh, a new tab, reopening the
 * browser — the server rendered the page as signed-out even though a valid
 * 180-day refresh token was sitting right there. Server Components cannot set
 * cookies, so they could not fix it themselves.
 *
 * Middleware is the only pre-render place that can both read and write cookies,
 * so the restore happens here. Mutating `request.cookies` before
 * NextResponse.next({ request }) makes the new access token visible to the
 * Server Component tree on this same request, so the first paint is already
 * authenticated — no flash of a logged-out header, no redirect loop.
 */
async function refreshTokens(refreshToken: string): Promise<RefreshedTokens | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: Partial<RefreshedTokens> };
    if (!json.success || !json.data?.accessToken || !json.data?.refreshToken) return null;
    return {
      accessToken: json.data.accessToken,
      refreshToken: json.data.refreshToken,
      expiresIn: json.data.expiresIn ?? 900,
      refreshTtlMs: json.data.refreshTtlMs ?? 60 * 60 * 24 * 7 * 1000,
    };
  } catch {
    // Never let an API hiccup turn a normal page view into a logout.
    return null;
  }
}

function setAuthHint(response: NextResponse, present: boolean) {
  if (present) {
    response.cookies.set(AUTH_HINT_COOKIE, '1', {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 180,
    });
  } else {
    response.cookies.delete(AUTH_HINT_COOKIE);
  }
}

function applyAuthCookies(response: NextResponse, tokens: RefreshedTokens) {
  const secure = process.env.NODE_ENV === 'production';
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: tokens.expiresIn,
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.round(tokens.refreshTtlMs / 1000),
  });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The canonical host is www. Vercel redirected the bare domain itself as a
  // domain setting; on Cloudflare Workers nothing does, so it lives here, as
  // a permanent 308 that keeps the path and query.
  const host = (request.headers.get('host') ?? '').toLowerCase();
  if (host === APEX_HOST) {
    const target = new URL(request.nextUrl.pathname + request.nextUrl.search, `https://www.${APEX_HOST}`);
    return NextResponse.redirect(target, 308);
  }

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

  // The filtered category route is only reachable through the rewrite below,
  // so it can never be crawled as a duplicate of /categories/{slug}.
  if (pathname === FILTERED_CATEGORY_PREFIX || pathname.startsWith(`${FILTERED_CATEGORY_PREFIX}/`)) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // URL normalisation for the crawlable catalogue. Slugs are canonical in
  // lowercase (the API resolves them case-insensitively), so an uppercase
  // variant — a typo, a shared link, a stored slug like "Festival-toys" —
  // becomes one 308 to the canonical path instead of a duplicate URL that
  // renders the same page. Query string is preserved.
  if (CANONICAL_CASE_PATHS.test(pathname) && pathname !== pathname.toLowerCase()) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.toLowerCase();
    return NextResponse.redirect(url, 308);
  }

  // Subcategories moved from `/categories/{cat}?subcategory={sub}` to the path
  // `/categories/{cat}/{sub}`. Redirecting here (not in the page) matters:
  // the page renders behind a streaming shell, so a redirect thrown there
  // reaches crawlers as a 200 with a meta refresh, not a real 3xx.
  const legacySub = request.nextUrl.searchParams.get('subcategory');
  const legacyMatch = /^\/categories\/([^/]+)\/?$/.exec(pathname);
  if (legacySub && legacyMatch && /^[a-z0-9-]+$/i.test(legacySub)) {
    const url = request.nextUrl.clone();
    url.pathname = `/categories/${legacyMatch[1]!.toLowerCase()}/${legacySub.toLowerCase()}`;
    url.searchParams.delete('subcategory');
    url.searchParams.delete('page');
    return NextResponse.redirect(url, 308);
  }

  // Restore the session BEFORE any redirect decision or Server Component render.
  // Only runs when the short-lived access cookie is gone but the long-lived
  // refresh cookie is still present — i.e. exactly the "came back after a while"
  // case, not on every request.
  const hadAccessCookie = request.cookies.has(ACCESS_COOKIE);
  const refreshCookie = request.cookies.get(REFRESH_COOKIE)?.value;

  let restored: RefreshedTokens | null = null;
  let refreshRejected = false;
  if (!hadAccessCookie && refreshCookie) {
    restored = await refreshTokens(refreshCookie);
    if (restored) {
      // Visible to Server Components on this very request.
      request.cookies.set(ACCESS_COOKIE, restored.accessToken);
      request.cookies.set(REFRESH_COOKIE, restored.refreshToken);
    } else {
      refreshRejected = true;
    }
  }

  // Authenticated if we still hold a live access token, or just minted one.
  // A refresh token the API rejected is dead: treat the visitor as signed out
  // rather than bouncing them around /account on a doomed credential.
  const hasToken = hadAccessCookie || restored !== null;

  if (pathname.startsWith('/account') && !hasToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // If already logged in, redirect away from auth pages
  if ((pathname === '/login' || pathname === '/register') && hasToken) {
    const redirectUrl = safeRedirectPath(request.nextUrl.searchParams.get('redirect'));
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
  const newGuestId = request.cookies.get(GUEST_ID_COOKIE)
    ? null
    : `guest_${crypto.randomUUID()}`;
  if (newGuestId) {
    request.cookies.set(GUEST_ID_COOKIE, newGuestId);
  }

  // Built AFTER every `request.cookies` mutation above (guest id, and any
  // access/refresh token restored by the silent refresh), then the `cookie`
  // header is re-serialised from them explicitly. This header object is a
  // snapshot — cloning it before those writes, as this used to, would hand the
  // Server Component tree the ORIGINAL cookie string and none of the new
  // values would be visible on this request.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', pathname);
  requestHeaders.set('cookie', request.cookies.toString());

  const filteredCategory = filteredCategoryPath(request.nextUrl);
  let response: NextResponse;
  if (filteredCategory) {
    const target = request.nextUrl.clone();
    target.pathname = filteredCategory;
    response = NextResponse.rewrite(target, { request: { headers: requestHeaders } });
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (newGuestId) {
    response.cookies.set(GUEST_ID_COOKIE, newGuestId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  }

  // Persist a session restored above so the very next navigation already has a
  // live access token and doesn't pay for another refresh round-trip.
  if (restored) {
    applyAuthCookies(response, restored);
  } else if (refreshRejected) {
    response.cookies.delete(ACCESS_COOKIE);
    response.cookies.delete(REFRESH_COOKIE);
  }

  // Keep the JS-readable hint in step with the real cookies. Only written when
  // it is wrong, so ordinary page views add no Set-Cookie header.
  const hasSession = hasToken || Boolean(refreshCookie && !refreshRejected);
  const hintPresent = request.cookies.has(AUTH_HINT_COOKIE);
  if (hasSession !== hintPresent) {
    setAuthHint(response, hasSession);
  }

  return response;
}

export const config = {
  // Runs on every route except static assets and API calls, so guest_id is
  // always present before a Server Component tries to read it. Excludes
  // /_next/, common static file extensions, and /api/ to avoid needless
  // middleware invocations on assets.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js)$|api/).*)'],
};
