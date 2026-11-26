export const DEFAULT_TRENDING_SEARCHES = [
  'LEGO',
  'Hot Wheels',
  'Barbie',
  'Funko Pop',
  'RC Cars',
] as const;

export const SEARCH_PASSIONS = [
  { label: 'Creative Builders', emoji: '🧱', href: '/explore/interest/stem-learning' },
  { label: 'Speed Garage', emoji: '🏎', href: '/explore/interest/cars-vehicles' },
  { label: 'Gift Station', emoji: '🎁', href: '/collections/gift-ideas' },
  { label: 'Collectors Club', emoji: '🏆', href: '/explore/interest/collectibles' },
] as const;

export const DEFAULT_POPULAR_BRANDS = [
  { label: 'LEGO', href: '/brands/lego' },
  { label: 'Hot Wheels', href: '/brands/hot-wheels' },
  { label: 'Hasbro', href: '/brands/hasbro' },
  { label: 'Mattel', href: '/brands/mattel' },
  { label: 'Funskool', href: '/brands/funskool' },
] as const;

export const SEARCH_COLLECTIONS = [
  { label: 'New Arrivals', href: '/collections/new-arrivals' },
  { label: 'Best Sellers', href: '/collections/best-sellers' },
  { label: 'Gift Ideas', href: '/collections/gift-ideas' },
  { label: 'Outdoor Fun', href: '/collections/outdoor-fun' },
] as const;

export const SEARCH_PLATFORMS = [
  { label: 'Little Explorers', href: '/explore/age/1-3-years' },
  { label: 'Creative Builders', href: '/explore/interest/stem-learning' },
  { label: 'Collectors Club', href: '/explore/interest/collectibles' },
  { label: 'Speed Garage', href: '/explore/interest/cars-vehicles' },
  { label: 'Gift Station', href: '/collections/gift-ideas' },
] as const;

// Names only things the shop actually sells (LEGO / Hot Wheels / Funko are
// not stocked, Nov 2026).
export const SEARCH_INPUT_PLACEHOLDER = 'Search RC cars, soft toys, diecast...';
