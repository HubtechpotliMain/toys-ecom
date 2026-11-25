/**
 * Render-time media host switch.
 *
 * Product images are stored with absolute `https://pub-<id>.r2.dev/...` URLs.
 * `r2.dev` is Cloudflare's development endpoint: rate-limited, not cached at
 * the edge, and a separate DNS + TLS connection for every visitor. The durable
 * fix is a custom domain on the media bucket (e.g. media.khilonajunction.com,
 * R2 → bucket → Settings → Custom Domains), which Cloudflare's CDN caches.
 *
 * Once that domain serves the same keys, set NEXT_PUBLIC_MEDIA_ORIGIN at build
 * time (e.g. `https://media.khilonajunction.com`). Every r2.dev URL is then
 * rewritten when rendered. Nothing stored changes: unset the variable and
 * rebuild to go back. Unset (the default) means URLs pass through untouched.
 */
const MEDIA_ORIGIN = (process.env.NEXT_PUBLIC_MEDIA_ORIGIN ?? '').replace(/\/+$/, '');
const R2_DEV = /^https:\/\/pub-[a-z0-9]+\.r2\.dev(?=\/)/i;

export function mediaUrl<T extends string | null | undefined>(url: T): T {
  if (!MEDIA_ORIGIN || typeof url !== 'string') return url;
  return url.replace(R2_DEV, MEDIA_ORIGIN) as T;
}

/** Origin (scheme + host) of an image URL, for a preconnect hint; null if not absolute. */
export function mediaOriginOf(url: string | null | undefined): string | null {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return null;
  try {
    return new URL(mediaUrl(url)).origin;
  } catch {
    return null;
  }
}

/**
 * Origin every product image is served from, for a `<link rel="preconnect">`
 * in the root layout: the DNS + TCP + TLS handshake (3 round trips, ~450 ms on
 * a 150 ms mobile link) then overlaps the HTML download instead of delaying
 * the first image. The bucket host is public (it is in every page's HTML).
 */
export const MEDIA_PRECONNECT_ORIGIN =
  MEDIA_ORIGIN ||
  (process.env.NEXT_PUBLIC_R2_HOSTNAME
    ? `https://${process.env.NEXT_PUBLIC_R2_HOSTNAME}`
    : 'https://pub-464047ea22fc4a1fa55c05f30301a867.r2.dev');

const R2_DEV_GLOBAL = /https:\/\/pub-[a-z0-9]+\.r2\.dev\//gi;

/**
 * Rewrite every r2.dev media host in a raw API response body, before it is
 * parsed. The storefront's one API client calls this, so every image a page
 * renders (cards, cart, wishlist, orders, blog, CMS blocks, brand logos)
 * follows NEXT_PUBLIC_MEDIA_ORIGIN without each component having to opt in.
 * Only the scheme+host prefix changes; object keys are untouched, and both
 * hosts serve the same bucket. A no-op when the variable is unset.
 */
export function rewriteMediaHosts(body: string): string {
  if (!MEDIA_ORIGIN || !body.includes('.r2.dev/')) return body;
  return body.replace(R2_DEV_GLOBAL, `${MEDIA_ORIGIN}/`);
}
