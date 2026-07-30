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
  { href: '/products', label: 'All Toys' },
  { href: '/categories', label: 'Educational Toys' },
  { href: '/search?q=rc+cars', label: 'RC Cars' },
  { href: '/search?q=stem', label: 'STEM Toys' },
  { href: '/explore/age/0-12-months', label: 'Baby Toys' },
  { href: '/search?q=board+games', label: 'Board Games' },
  { href: '/search?q=outdoor', label: 'Outdoor Toys' },
  { href: '/search?q=soft+toys', label: 'Soft Toys' },
] as const;

export const FOOTER_HELP = [
  { href: '/contact', label: 'Contact' },
  { href: '/faq', label: 'FAQs' },
  { href: '/track-order', label: 'Track Order' },
  { href: '/shipping-policy', label: 'Shipping' },
  { href: '/returns', label: 'Returns' },
  { href: '/cancellation', label: 'Cancellation' },
  { href: '/gift-cards', label: 'Gift Cards' },
  { href: '/support', label: 'Support' },
] as const;

export const FOOTER_COMPANY = [
  { href: '/about', label: 'About Us' },
  { href: '/careers', label: 'Careers' },
  { href: '/become-seller', label: 'Become Seller' },
  { href: '/blog', label: 'Blog' },
  { href: '/affiliate', label: 'Affiliate' },
  { href: '/store-locator', label: 'Store Locator' },
  { href: '/press', label: 'Press' },
  { href: '/investor', label: 'Investor' },
] as const;

export const FOOTER_LEGAL = [
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms' },
  { href: '/refund', label: 'Refund Policy' },
  { href: '/shipping-policy', label: 'Shipping Policy' },
  { href: '/cookies', label: 'Cookies' },
  { href: '/security', label: 'Security' },
  { href: '/compliance', label: 'Compliance' },
] as const;
