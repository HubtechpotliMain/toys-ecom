/** Same-origin path the admin browser uses; Next.js proxies it to Railway. */
export const ADMIN_API_PROXY_PREFIX = '/api/backend';

/** Canonical production Nest API (includes `/v1`) — Railway public URL. */
export const PRODUCTION_API_UPSTREAM =
  'https://toy-junction-production.up.railway.app/v1';

/**
 * Accept only real http(s) API bases. Reject placeholders like `[SENSITIVE]`,
 * relative paths, or `/api/backend` — those produce Upload failed (404) in the browser.
 */
export function isValidApiUpstream(raw: string | undefined | null): boolean {
  const v = raw?.trim();
  if (!v) return false;
  if (/^\[.+\]$/.test(v)) return false; // redacted/placeholder env values
  if (v.startsWith('/') || v.includes('api/backend')) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeUpstream(raw: string): string {
  let base = raw.trim().replace(/\/$/, '');
  // Allow API_URL=https://host without /v1
  if (base && !/\/v1$/i.test(base)) {
    base = `${base}/v1`;
  }
  return base;
}

function readEnvUpstream(): string | null {
  const candidates = [process.env.API_URL, process.env.NEXT_PUBLIC_API_URL];
  for (const raw of candidates) {
    if (!isValidApiUpstream(raw)) continue;
    return normalizeUpstream(raw!);
  }
  return null;
}

/**
 * Upstream Nest API base (includes `/v1`).
 * Prefer API_URL (server-only) then NEXT_PUBLIC_API_URL.
 * On Vercel/production, never fall back to localhost — that breaks login.
 */
export function getConfiguredApiUpstream(): string {
  const fromEnv = readEnvUpstream();
  if (fromEnv) return fromEnv;

  const isProdRuntime =
    process.env.VERCEL === '1' ||
    process.env.NODE_ENV === 'production' ||
    process.env.RAILWAY_ENVIRONMENT === 'production';

  if (isProdRuntime) return PRODUCTION_API_UPSTREAM;
  return 'http://localhost:3001/v1';
}

/**
 * Resolve the API base the admin client should call.
 * In the browser on non-local hosts, use same-origin `/api/backend`
 * so Railway CORS never blocks the UI.
 */
export function getAdminApiBase(): string {
  const upstream = getConfiguredApiUpstream();
  if (typeof window === 'undefined') return upstream;

  const host = window.location.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  const upstreamIsLocal = /localhost|127\.0\.0\.1/.test(upstream);
  if (isLocalHost && upstreamIsLocal) return upstream;

  return ADMIN_API_PROXY_PREFIX;
}

/** The API under the storefront's own domain (DNS: CNAME to Railway). */
export const SAME_SITE_API_UPSTREAM = 'https://api.khilonajunction.com/v1';
const SESSION_COOKIE_SITE = 'khilonajunction.com';

function isOnSite(hostname: string, site: string): boolean {
  return hostname === site || hostname.endsWith(`.${site}`);
}

/**
 * Where multipart uploads are sent, in order of preference.
 *
 * The admin session cookie is scoped to `.khilonajunction.com`, and the API
 * refuses any admin request that arrives without it. A browser on
 * `admin.khilonajunction.com` therefore only authenticates against an API host
 * on the SAME site. Sending uploads to the bare Railway hostname
 * (`*.up.railway.app`) can never work: it is a different site, the browser
 * withholds the cookie, and the API answers 401.
 *
 *   1. The same-site API host, straight to Railway with no proxy in between,
 *      so large files are not limited by the admin host's request-body cap.
 *   2. The same-origin `/api/backend` proxy, which always carries the cookie.
 *      `uploadWithAuth` falls back to it if host 1 is refused for a missing
 *      session cookie.
 */
export function getAdminUploadBases(): string[] {
  if (typeof window === 'undefined') return [getConfiguredApiUpstream()];

  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') return [getAdminMediaUploadBase()];

  const bases: string[] = [];
  const configured = process.env.NEXT_PUBLIC_API_URL;
  const configuredHost = isValidApiUpstream(configured) ? new URL(configured!).hostname : null;

  if (isOnSite(host, SESSION_COOKIE_SITE)) {
    // Use the configured API only when the cookie can actually reach it.
    bases.push(
      configuredHost && isOnSite(configuredHost, SESSION_COOKIE_SITE)
        ? normalizeUpstream(configured!)
        : SAME_SITE_API_UPSTREAM,
    );
  } else if (configuredHost) {
    // Preview or staging deployments on another domain: best effort.
    bases.push(normalizeUpstream(configured!));
  }
  bases.push(ADMIN_API_PROXY_PREFIX);
  return bases;
}

/**
 * Multipart uploads must bypass the Vercel `/api/backend` proxy —
 * serverless request bodies cap around ~4.5MB and return HTTP 413.
 * Hit Railway directly (CORS allows *.khilonajunction.com + *.vercel.app).
 */
export function getAdminMediaUploadBase(): string {
  if (typeof window === 'undefined') return getConfiguredApiUpstream();

  const host = window.location.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  const fromPublic = process.env.NEXT_PUBLIC_API_URL;
  if (isValidApiUpstream(fromPublic)) {
    const upstream = normalizeUpstream(fromPublic!);
    if (isLocalHost || !/localhost|127\.0\.0\.1/.test(upstream)) return upstream;
  }
  if (isLocalHost) return getConfiguredApiUpstream();
  return PRODUCTION_API_UPSTREAM;
}
