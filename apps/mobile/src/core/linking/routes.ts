import { SLUG_RE, UUID_RE } from '@/core/utils/ids';
import { WEB_HOSTNAME } from '@/core/config/env';

/**
 * Storefront URL → in-app route (docs/mobile/01-mobile-architecture.md §11).
 *
 * Allowlist, not a catch-all: anything not matched here opens nothing (the
 * OS falls back to the browser). Parameters are validated before they reach
 * a screen. Checkout, auth callbacks and the API are never deep-linkable.
 */
export interface ResolvedRoute {
  pathname: string;
  params?: Record<string, string>;
  requiresAuth?: boolean;
}

const HOSTS = new Set([WEB_HOSTNAME, WEB_HOSTNAME.replace(/^www\./, ''), 'www.khilonajunction.com', 'khilonajunction.com']);

const slug = (s: string | undefined) => (s && SLUG_RE.test(s) ? s.toLowerCase() : null);

export function resolveDeepLink(url: string): ResolvedRoute | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const isScheme = u.protocol === 'khilonajunction:';
  if (!isScheme && (u.protocol !== 'https:' || !HOSTS.has(u.hostname.toLowerCase()))) return null;

  // Custom scheme carries the web path as-is: khilonajunction://products/x
  const path = (isScheme ? `/${u.host}${u.pathname}` : u.pathname).replace(/\/+$/, '').toLowerCase() || '/';
  const parts = path.split('/').filter(Boolean);
  const [a, b, c] = parts;

  if (parts.length === 0) return { pathname: '/(tabs)' };

  if ((a === 'products' || a === 'product') && slug(b) && parts.length === 2) return { pathname: '/products/[slug]', params: { slug: slug(b)! } };
  if ((a === 'categories' || a === 'category') && slug(b)) {
    if (parts.length === 2) return { pathname: '/categories/[slug]', params: { slug: slug(b)! } };
    if (parts.length === 3 && slug(c)) return { pathname: '/categories/[slug]/[sub]', params: { slug: slug(b)!, sub: slug(c)! } };
  }
  if (a === 'categories' && parts.length === 1) return { pathname: '/(tabs)/categories' };
  if (a === 'brands' && slug(b) && parts.length === 2) return { pathname: '/brands/[slug]', params: { slug: slug(b)! } };
  if (a === 'collections' && slug(b) && parts.length === 2) return { pathname: '/collections/[slug]', params: { slug: slug(b)! } };
  if (a === 'explore' && slug(b) && slug(c) && parts.length === 3) return { pathname: '/explore/[type]/[slug]', params: { type: slug(b)!, slug: slug(c)! } };
  if (a === 'search' && parts.length === 1) {
    const q = u.searchParams.get('q')?.slice(0, 120) ?? '';
    return { pathname: '/(tabs)/search', params: q ? { q } : undefined };
  }
  if (a === 'products' && parts.length === 1) return { pathname: '/products', params: Object.fromEntries([...u.searchParams.entries()].slice(0, 8)) };
  if (a === 'account' && b === 'orders') {
    if (parts.length === 2) return { pathname: '/account/orders', requiresAuth: true };
    if (parts.length === 3 && c && UUID_RE.test(c)) return { pathname: '/account/orders/[id]', params: { id: c }, requiresAuth: true };
  }
  if (a === 'wishlist' && parts.length === 1) return { pathname: '/account/wishlist' };
  if (a === 'cart' && parts.length === 1) return { pathname: '/(tabs)/cart' };
  if (a === 'track-order' && parts.length === 1) return { pathname: '/orders/track' };
  if (a === 'pages' && slug(b) && parts.length === 2) return { pathname: '/pages/[slug]', params: { slug: slug(b)! } };
  if (a === 'policies' && slug(b) && parts.length === 2) return { pathname: '/policies/[slug]', params: { slug: slug(b)! } };
  if (a === 'faq' && parts.length === 1) return { pathname: '/pages/faq' };
  return null;
}

/** Inverse mapping for share sheets: the canonical web URL for a screen. */
export function webUrlFor(kind: 'product' | 'category' | 'brand' | 'collection' | 'order', slugOrId: string, sub?: string): string {
  const base = `https://${WEB_HOSTNAME}`;
  switch (kind) {
    case 'product':
      return `${base}/products/${slugOrId}`;
    case 'category':
      return sub ? `${base}/categories/${slugOrId}/${sub}` : `${base}/categories/${slugOrId}`;
    case 'brand':
      return `${base}/brands/${slugOrId}`;
    case 'collection':
      return `${base}/collections/${slugOrId}`;
    case 'order':
      return `${base}/account/orders/${slugOrId}`;
  }
}
