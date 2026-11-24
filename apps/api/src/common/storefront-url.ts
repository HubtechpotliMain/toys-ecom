/**
 * The public storefront origin, as seen from the API or the worker.
 *
 * Three variables have carried this over time (WEB_URL, STOREFRONT_URL,
 * WEB_APP_URL) and a service that has none of them used to fall back to
 * localhost: revalidation calls went nowhere and the SEO health run reported
 * "not configured" (the worker, live, 24 Nov 2026). In production the
 * canonical site is used instead, so a missing variable degrades to the right
 * host rather than to a dead one.
 */
export const CANONICAL_STOREFRONT_URL = 'https://www.khilonajunction.com';

export function resolveStorefrontUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  for (const key of ['WEB_URL', 'STOREFRONT_URL', 'WEB_APP_URL', 'NEXT_PUBLIC_SITE_URL'] as const) {
    const value = env[key]?.trim();
    if (value && /^https?:\/\//i.test(value)) return value.replace(/\/+$/, '');
  }
  const production = env.NODE_ENV === 'production' || env.OPS_ENVIRONMENT === 'production';
  return production ? CANONICAL_STOREFRONT_URL : null;
}
