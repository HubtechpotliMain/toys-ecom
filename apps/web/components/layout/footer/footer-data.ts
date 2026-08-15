/** Footer link groups — prefer real routes; fallbacks go to closest existing pages. */

export const FOOTER_SHOP_LINKS = [
  { href: '/products', label: 'All Toys' },
  { href: '/categories', label: 'Educational Toys' },
  { href: '/collections', label: 'Collections' },
  { href: '/search?q=rc+cars', label: 'RC Cars' },
  { href: '/search?q=stem', label: 'STEM Toys' },
  { href: '/explore/age/0-12-months', label: 'Baby Toys' },
  { href: '/search?q=board+games', label: 'Board Games' },
  { href: '/search?q=outdoor', label: 'Outdoor Toys' },
  { href: '/search?q=soft+toys', label: 'Soft Toys' },
] as const;

export const FOOTER_HELP_LINKS = [
  { href: '/contact', label: 'Contact' },
  { href: '/faq', label: 'FAQs' },
  { href: '/track-order', label: 'Track Order' },
  { href: '/shipping-policy', label: 'Shipping' },
  { href: '/returns', label: 'Returns' },
  { href: '/cancellation', label: 'Cancellation' },
  { href: '/gift-cards', label: 'Gift Cards' },
  { href: '/support', label: 'Support' },
] as const;

export const FOOTER_COMPANY_LINKS = [
  { href: '/about', label: 'About Us' },
  { href: '/careers', label: 'Careers' },
  { href: '/become-seller', label: 'Become Seller' },
  { href: '/blog', label: 'Blog' },
  { href: '/affiliate', label: 'Affiliate' },
  { href: '/store-locator', label: 'Store Locator' },
  { href: '/press', label: 'Press' },
  { href: '/investor', label: 'Investor' },
] as const;

export const FOOTER_LEGAL_LINKS = [
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms' },
  { href: '/refund', label: 'Refund Policy' },
  { href: '/shipping-policy', label: 'Shipping Policy' },
  { href: '/cookies', label: 'Cookies' },
  { href: '/security', label: 'Security' },
  { href: '/compliance', label: 'Compliance' },
] as const;

export const FOOTER_BRAND_PILLS = [
  { name: 'LEGO', href: '/brands' },
  { name: 'Hot Wheels', href: '/brands' },
  { name: 'Funskool', href: '/brands' },
  { name: 'Mattel', href: '/brands' },
  { name: 'Hasbro', href: '/brands' },
  { name: 'Barbie', href: '/brands' },
  { name: 'Fisher-Price', href: '/brands' },
  { name: 'Skillmatics', href: '/brands' },
] as const;

export const FOOTER_SOCIAL = [
  { label: 'Instagram', href: 'https://www.instagram.com/', icon: 'instagram' },
  { label: 'Facebook', href: 'https://www.facebook.com/', icon: 'facebook' },
  { label: 'YouTube', href: 'https://www.youtube.com/', icon: 'youtube' },
  { label: 'Pinterest', href: 'https://www.pinterest.com/', icon: 'pinterest' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/', icon: 'linkedin' },
  { label: 'Twitter', href: 'https://twitter.com/', icon: 'twitter' },
] as const;

export const FOOTER_PAYMENTS = [
  'Visa',
  'Mastercard',
  'RuPay',
  'UPI',
  'Paytm',
  'PhonePe',
  'Google Pay',
  'Cash on Delivery',
] as const;

/** Layered railway palette (footer-local; does not replace global tokens) */
export const FOOTER_COLORS = {
  ctaBg: '#FFD400',
  ctaHover: '#FFC400',
  mainBg: '#FFF7CC',
  mainBgAlt: '#FFF4B3',
  ink: '#0B1220',
  muted: '#394150',
  bottomBg: '#0B1220',
  white: '#FFFFFF',
} as const;
