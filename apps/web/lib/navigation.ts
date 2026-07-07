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

export const MAIN_NAV = [
  { href: '/explore', label: 'Explore' },
  { href: '/brands', label: 'Brands' },
  { href: '/collections/best-sellers', label: 'Collections' },
  { href: '/products?sort=popular', label: 'Offers' },
  { href: '/collections/new-arrivals', label: 'New Arrivals' },
  { href: '/account/orders', label: 'Track Order' },
] as const;

export const MEGA_QUICK_LINKS = [
  { href: '/explore/gift-finder', label: 'Gift Finder' },
  { href: '/collections/gift-ideas', label: 'Gift Collections' },
  { href: '/collections/outdoor-fun', label: 'Outdoor Toys' },
  { href: '/products?featured=true', label: 'Trending Toys' },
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

export const EXPLORE_SECTIONS = [
  { type: 'age', label: 'Explore by Age', href: '/explore#age' },
  { type: 'interest', label: 'Explore by Interest', href: '/explore#interest' },
  { type: 'occasion', label: 'Explore by Occasion', href: '/explore#occasion' },
  { type: 'budget', label: 'Shop by Budget', href: '/explore#budget' },
] as const;
