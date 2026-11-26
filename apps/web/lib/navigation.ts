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

// A hardcoded CATEGORY_NAV constant used to live here, backing the desktop
// "All Categories" mega-menu (AllCategoriesMegaMenu.tsx) and the mobile
// categories sheet (MobileDiscoveryGrid.tsx). Its category labels/hrefs
// ("Baby Toys" -> /categories/baby-toys, "Dolls", "Kids Toys", etc.) didn't
// match the real, live category taxonomy, and every subcategory link within
// a column pointed at the same href regardless of which one was clicked.
// Both components now fetch real category+subcategory data from
// /homepage/header-category-navigation instead — the same source that
// already correctly drives the horizontal category tabs — so removed rather
// than left as dead/misleading data.

export const PRICE_BANDS = [
  { label: 'Under ₹299', href: '/explore/budget/under-299' },
  { label: '₹300 – ₹499', href: '/explore/budget/300-499' },
  { label: '₹500 – ₹999', href: '/explore/budget/500-999' },
  // '₹1000 – ₹1999' (/explore/budget/1000-1999) and '₹2000 & Above'
  // (/explore/budget/2000-above) were removed 26 Nov 2026: both URLs answer
  // 404 because no such budget dimension exists in the catalogue, so every
  // page linked to two broken URLs from the mega-menu, price dropdown and
  // mobile grid. Re-add them once the dimensions exist in admin.
] as const;

export const TRENDING_NAV = [
  { label: 'Trending Today', href: '/explore/trending/trending-today' },
  { label: "Editor's Picks", href: '/explore/trending/editors-picks' },
  { label: 'New Arrivals', href: '/collections/new-arrivals' },
  { label: 'Best Sellers', href: '/collections/best-sellers' },
  { label: 'Gift Ideas', href: '/collections/gift-ideas' },
] as const;

export const PROMO_STRIP_ITEMS = [
  'Free Shipping on Eligible Orders',
  'New User Offers',
  'Cash on Delivery Available',
  'Easy Returns',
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
