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

export function getSiteUrl(): string {
  const configuredUrl =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.VERCEL_PROJECT_PRODUCTION_URL ??
    'http://localhost:3000';
  const candidate = /^https?:\/\//i.test(configuredUrl)
    ? configuredUrl
    : `https://${configuredUrl}`;

  try {
    return new URL(candidate).origin;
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
