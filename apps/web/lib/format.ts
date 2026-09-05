export function parseMoney(amount: string | number): number {
  return typeof amount === 'string' ? parseFloat(amount) || 0 : amount;
}

export function formatPrice(amount: string | number, currency = 'INR'): string {
  const value = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function calculateDiscount(
  price: string,
  compareAt: string | null,
): number | null {
  if (!compareAt) return null;
  const p = parseFloat(price);
  const c = parseFloat(compareAt);
  if (c <= p) return null;
  return Math.round(((c - p) / c) * 100);
}

/** Production apex domain; the canonical host is its `www.` subdomain. */
const CANONICAL_APEX = 'khilonajunction.com';

export function getSiteUrl(): string {
  const configuredUrl =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.VERCEL_PROJECT_PRODUCTION_URL ??
    'http://localhost:3000';
  const candidate = /^https?:\/\//i.test(configuredUrl)
    ? configuredUrl
    : `https://${configuredUrl}`;

  try {
    const url = new URL(candidate);
    // The storefront is served on www (Vercel 308s the apex there). If the
    // configured site URL is the bare apex, every canonical, sitemap entry,
    // og:url and schema URL would point at a redirect — confirmed live on all
    // 292 canonicals in Sept 2026. Normalise to the serving host.
    if (url.hostname === CANONICAL_APEX) url.hostname = `www.${CANONICAL_APEX}`;
    return url.origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function absoluteUrl(path: string): string {
  const base = getSiteUrl().replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function variantLabel(attributes: Record<string, string>): string {
  return Object.entries(attributes)
    .map(([key, value]) => `${key}: ${value}`)
    .join(' · ');
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Human label for an order / fulfilment status code: "out_for_delivery" →
 * "Out for delivery". Unknown codes fall back to the same transformation
 * rather than leaking the raw enum to the customer.
 */
export function formatStatusLabel(status: string | null | undefined): string {
  if (!status) return '';
  const s = String(status).replace(/[_-]+/g, ' ').trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
