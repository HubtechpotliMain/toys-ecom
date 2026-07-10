export const SITE_NAME = 'Khilona Junction';

export const AGE_BANDS = [
  { label: '0–12 Months', href: '/explore/age/0-12-months', emoji: '🍼' },
  { label: '1–3 Years', href: '/explore/age/1-3-years', emoji: '🧸' },
  { label: '3–5 Years', href: '/explore/age/3-5-years', emoji: '🎨' },
  { label: '5–8 Years', href: '/explore/age/5-8-years', emoji: '🚀' },
  { label: '8–12 Years', href: '/explore/age/8-12-years', emoji: '🎯' },
  { label: 'Teenagers', href: '/explore/age/13-18-years', emoji: '🎮' },
  { label: 'Adults & Collectibles', href: '/explore/age/adults', emoji: '✨' },
] as const;

/** Premium desktop header navigation — sentence case, minimal IA */
export const DESKTOP_HEADER_NAV = [
  { href: '/products', label: 'Shop' },
  { href: '/brands', label: 'Brands' },
  { href: '/collections/best-sellers', label: 'Collections' },
  { href: '/collections/new-arrivals', label: 'New Arrivals' },
  { href: '/collections/gift-ideas', label: 'Gifts' },
  { href: '/about', label: 'About' },
] as const;

export const FOOTER_SHOP = [
  { href: '/explore', label: 'Explore' },
  { href: '/products', label: 'All Products' },
  { href: '/brands', label: 'Brands' },
  { href: '/collections/new-arrivals', label: 'New Arrivals' },
  { href: '/search', label: 'Search' },
] as const;

export const FOOTER_HELP = [
  { href: '/faq', label: 'FAQ' },
  { href: '/contact', label: 'Contact' },
  { href: '/shipping-policy', label: 'Shipping' },
  { href: '/refund', label: 'Returns' },
] as const;

export const FOOTER_COMPANY = [
  { href: '/about', label: 'About Us' },
  { href: '/blog', label: 'Blog' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
] as const;
