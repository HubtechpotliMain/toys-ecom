/**
 * What the search box offers before anyone has typed, and the shortcuts it
 * mixes into suggestions.
 *
 * Every entry must lead to something the shop really has. The earlier lists
 * named brands that are not stocked (LEGO, Hot Wheels, Hasbro, Mattel,
 * Funskool, Funko) and pages that do not exist, so the first thing a shopper
 * tapped in search was often a 404 or an empty page.
 * `lib/__tests__/search-constants.test.ts` checks the brand, category and
 * search-term entries against the catalogue snapshot.
 */

/** Shown until the API's own trending list arrives. Each returns products. */
export const DEFAULT_TRENDING_SEARCHES = [
  'Remote control car',
  'Teddy bear',
  'Doll',
  'Kitchen set',
  'Building blocks',
] as const;

export const SEARCH_PASSIONS = [
  { label: 'Creative Builders', emoji: '🧱', href: '/explore/interest/building-blocks' },
  { label: 'Speed Garage', emoji: '🏎', href: '/categories/remote-control-rc' },
  { label: 'Gift Station', emoji: '🎁', href: '/explore/occasion/birthday-gifts' },
  { label: 'Collectors Club', emoji: '🏆', href: '/categories/collectibles' },
] as const;

/** Brands with products in the shop today, and the way to all of them. */
export const DEFAULT_POPULAR_BRANDS = [
  { label: 'Ekta', href: '/brands/ekta' },
  { label: 'Manku', href: '/brands/manku' },
  { label: 'Centy', href: '/brands/centy' },
  { label: 'TNS', href: '/brands/tns' },
  { label: 'All brands', href: '/brands' },
] as const;

export const SEARCH_COLLECTIONS = [
  { label: 'New Arrivals', href: '/collections/new-arrivals' },
  { label: 'Best Sellers', href: '/collections/best-sellers' },
  { label: 'Outdoor Fun', href: '/collections/outdoor-fun' },
] as const;

export const SEARCH_PLATFORMS = [
  { label: 'Little Explorers', href: '/explore/age/1-3-years' },
  { label: 'Creative Builders', href: '/explore/interest/building-blocks' },
  { label: 'Collectors Club', href: '/categories/collectibles' },
  { label: 'Speed Garage', href: '/categories/remote-control-rc' },
  { label: 'Gift Station', href: '/explore/occasion/birthday-gifts' },
] as const;


// Names only things the shop actually sells (LEGO / Hot Wheels / Funko are
// not stocked, Nov 2026).
export const SEARCH_INPUT_PLACEHOLDER = 'Search RC cars, soft toys, diecast...';
