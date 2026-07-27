/** Same-origin path the admin browser uses; Next.js rewrites it to Railway. */
export const ADMIN_API_PROXY_PREFIX = '/api/backend';

/** Upstream Nest API base (includes `/v1`). Used by Next rewrites and SSR. */
export function getConfiguredApiUpstream(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1').replace(/\/$/, '');
}

/**
 * Resolve the API base the admin client should call.
 * In the browser on non-local hosts (or when upstream is remote), use the
 * same-origin `/api/backend` proxy so Railway CORS never blocks the UI.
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
