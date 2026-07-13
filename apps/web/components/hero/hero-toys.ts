/**
 * Hero World of Toys — Version 1.0 local asset config.
 *
 * Future: replace `getHeroToys()` body with an Admin API / R2 fetch.
 * Hero components only consume `HeroToyConfig` — never hardcode paths.
 *
 * Local asset root must match `apps/web/public/Toys` exactly (Linux is case-sensitive).
 */
export const HERO_TOY_ASSET_BASE = '/Toys';

export type HeroToyAnimationType =
  | 'train'
  | 'car'
  | 'teddy'
  | 'robot'
  | 'blocks'
  | 'football'
  | 'airplane'
  | 'dinosaur';

export interface HeroToyConfig {
  id: string;
  title: string;
  image: string;
  href: string;
  category: string;
  animationType: HeroToyAnimationType;
  desktopScale: number;
  mobileScale: number;
  order: number;
  /** Mobile shows a tighter set of four arrivals */
  mobileVisible: boolean;
  /** Base image width before scale (px) — kept large for platform presence */
  width: { desktop: number; tablet: number; mobile: number };
}

/**
 * Shared platform seat for the entire row.
 * Tracks sit near ~13–15% from the bottom; the platform surface is above them.
 */
export const HERO_TOY_PLATFORM = {
  /** Distance of the toy baselines above the hero bottom */
  bottom: {
    mobile: '22%',
    tablet: '24%',
    desktop: '26%',
  },
  /** Horizontal inset so the row breathes inside the station */
  insetX: {
    mobile: '3%',
    tablet: '4%',
    desktop: '5%',
  },
  gap: {
    mobile: '0.5rem',
    tablet: '0.85rem',
    desktop: '1.15rem',
  },
} as const;

/**
 * One clean line on the platform — readable sizes, train slightly largest.
 */
const HERO_TOYS_V1: readonly HeroToyConfig[] = [
  {
    id: 'car',
    title: 'Sports Car',
    image: `${HERO_TOY_ASSET_BASE}/car.webp`,
    href: '/collections/speed-garage',
    category: 'Vehicles',
    animationType: 'car',
    desktopScale: 1,
    mobileScale: 1,
    order: 1,
    mobileVisible: true,
    width: { desktop: 200, tablet: 168, mobile: 132 },
  },
  {
    id: 'teddy',
    title: 'Classic Teddy',
    image: `${HERO_TOY_ASSET_BASE}/teddy.webp`,
    href: '/collections/soft-toys',
    category: 'Soft Toys',
    animationType: 'teddy',
    desktopScale: 1,
    mobileScale: 1,
    order: 2,
    mobileVisible: true,
    width: { desktop: 188, tablet: 158, mobile: 124 },
  },
  {
    id: 'train',
    title: 'Premium Train',
    image: `${HERO_TOY_ASSET_BASE}/train.webp`,
    href: '/collections/trains',
    category: 'Vehicles',
    animationType: 'train',
    desktopScale: 1.08,
    mobileScale: 1.05,
    order: 3,
    mobileVisible: true,
    width: { desktop: 230, tablet: 190, mobile: 148 },
  },
  {
    id: 'robot',
    title: 'Explorer Robot',
    image: `${HERO_TOY_ASSET_BASE}/robot.webp`,
    href: '/collections/stem-toys',
    category: 'STEM Toys',
    animationType: 'robot',
    desktopScale: 1,
    mobileScale: 1,
    order: 4,
    mobileVisible: true,
    width: { desktop: 196, tablet: 164, mobile: 128 },
  },
  {
    id: 'blocks',
    title: 'Building Blocks',
    image: `${HERO_TOY_ASSET_BASE}/blocks.webp`,
    href: '/collections/creative-builders',
    category: 'Builders',
    animationType: 'blocks',
    desktopScale: 1,
    mobileScale: 0.95,
    order: 5,
    mobileVisible: false,
    width: { desktop: 180, tablet: 150, mobile: 118 },
  },
  {
    id: 'football',
    title: 'Match Football',
    image: `${HERO_TOY_ASSET_BASE}/football.webp`,
    href: '/collections/sports-toys',
    category: 'Sports Toys',
    animationType: 'football',
    desktopScale: 0.92,
    mobileScale: 0.9,
    order: 6,
    mobileVisible: false,
    width: { desktop: 128, tablet: 108, mobile: 88 },
  },
  {
    id: 'airplane',
    title: 'Sky Flyer',
    image: `${HERO_TOY_ASSET_BASE}/airplane.webp`,
    href: '/collections/vehicles',
    category: 'Vehicles',
    animationType: 'airplane',
    desktopScale: 1,
    mobileScale: 0.95,
    order: 7,
    mobileVisible: false,
    width: { desktop: 200, tablet: 168, mobile: 128 },
  },
  {
    id: 'dinosaur',
    title: 'Mighty Dinosaur',
    image: `${HERO_TOY_ASSET_BASE}/dinosaur.webp`,
    href: '/collections/little-explorers',
    category: 'Explorers',
    animationType: 'dinosaur',
    desktopScale: 1.02,
    mobileScale: 1,
    order: 8,
    mobileVisible: false,
    width: { desktop: 214, tablet: 178, mobile: 136 },
  },
] as const;

/** Local V1 source — swap this function later for API / R2 without touching Hero. */
export function getHeroToys(): readonly HeroToyConfig[] {
  return HERO_TOYS_V1;
}

export function getHeroToyById(id: string): HeroToyConfig | undefined {
  return getHeroToys().find((toy) => toy.id === id);
}
