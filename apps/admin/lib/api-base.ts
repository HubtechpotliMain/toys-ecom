/** Same-origin path the admin browser uses; Next.js proxies it to Railway. */
export const ADMIN_API_PROXY_PREFIX = '/api/backend';

/** Canonical production Nest API (includes `/v1`) — Railway public URL. */
export const PRODUCTION_API_UPSTREAM =
  'https://toy-junction-production.up.railway.app/v1';

function normalizeUpstream(raw: string): string {
  let base = raw.trim().replace(/\/$/, '');
  // Allow API_URL=https://host without /v1
  if (base && !/\/v1$/i.test(base)) {
    base = `${base}/v1`;
  }
  return base;
}

/**
 * Upstream Nest API base (includes `/v1`).
 * Prefer API_URL (server-only) then NEXT_PUBLIC_API_URL.
 * On Vercel/production, never fall back to localhost — that breaks login.
 */
export function getConfiguredApiUpstream(): string {
  const fromEnv = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL;
  if (fromEnv?.trim()) return normalizeUpstream(fromEnv);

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
  if (fromPublic?.trim()) {
    const upstream = normalizeUpstream(fromPublic);
    if (isLocalHost || !/localhost|127\.0\.0\.1/.test(upstream)) return upstream;
  }
  if (isLocalHost) return getConfiguredApiUpstream();
  return PRODUCTION_API_UPSTREAM;
}
