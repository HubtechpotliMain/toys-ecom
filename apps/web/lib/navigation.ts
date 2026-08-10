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

/** Dense marketplace category nav (header row 2) — top-level category with mega-menu subcategory columns */
export const CATEGORY_NAV = [
  {
    href: '/products',
    label: 'All Categories',
    columns: [
      { title: 'Shop by Category', links: ['Baby Toys', 'Kids Toys', 'Dolls', 'Action Figures', 'RC Toys'] },
      { title: 'Shop by Age', links: ['0–12 Months', '1–3 Years', '3–5 Years', '5–8 Years'] },
    ],
  },
  {
    href: '/categories/baby-toys',
    label: 'Baby Toys',
    columns: [
      { title: 'Shop by Type', links: ['Rattles', 'Teethers', 'Musical Toys', 'Soft Toys'] },
      { title: 'Shop by Age', links: ['0–6 Months', '6–12 Months', '1–2 Years'] },
    ],
  },
  {
    href: '/categories/kids-toys',
    label: 'Kids Toys',
    columns: [
      { title: 'Shop by Type', links: ['Building Sets', 'Play Kitchens', 'Ride-Ons'] },
      { title: 'Shop by Age', links: ['2–4 Years', '4–6 Years', '6–8 Years'] },
    ],
  },
  {
    href: '/categories/dolls',
    label: 'Dolls',
    columns: [{ title: 'Shop by Type', links: ['Fashion Dolls', 'Baby Dolls', 'Doll Houses', 'Doll Accessories'] }],
  },
  {
    href: '/categories/action-figures',
    label: 'Action Figures',
    columns: [{ title: 'Shop by Type', links: ['Superheroes', 'Collectible Figures', 'Playsets'] }],
  },
  {
    href: '/categories/remote-control',
    label: 'Remote Control',
    columns: [{ title: 'Shop by Type', links: ['RC Cars', 'RC Drones', 'RC Boats', 'RC Helicopters'] }],
  },
  {
    href: '/categories/educational',
    label: 'Educational',
    columns: [{ title: 'Shop by Skill', links: ['STEM Toys', 'Puzzles', 'Flash Cards', 'Coding Kits'] }],
  },
  {
    href: '/categories/outdoor',
    label: 'Outdoor',
    columns: [{ title: 'Shop by Type', links: ['Sports Toys', 'Water Toys', 'Sandpits', 'Swings & Slides'] }],
  },
  {
    href: '/categories/games',
    label: 'Games',
    columns: [{ title: 'Shop by Type', links: ['Board Games', 'Card Games', 'Puzzles'] }],
  },
  {
    href: '/categories/collectibles',
    label: 'Collectibles',
    columns: [{ title: 'Shop by Type', links: ['Trading Cards', 'Die-Cast', 'Limited Edition'] }],
  },
  { href: '/collections/offers', label: 'Offers', columns: [], highlight: true },
] as const;

export const PRICE_BANDS = [
  { label: 'Under ₹299', href: '/explore/budget/under-299' },
  { label: '₹300 – ₹499', href: '/explore/budget/300-499' },
  { label: '₹500 – ₹999', href: '/explore/budget/500-999' },
  { label: '₹1000 – ₹1999', href: '/explore/budget/1000-1999' },
  { label: '₹2000 & Above', href: '/explore/budget/2000-above' },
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
