/**
 * Hero World of Toys — Version 1.0
 * Mobile (<768px): 4 toys · Tablet/Desktop: all 8
 * Paths must match `apps/web/public/Toys` (case-sensitive on Vercel).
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
  /** Only these render below the md breakpoint */
  mobileVisible: boolean;
  width: { desktop: number; tablet: number; mobile: number };
}

/** Parked at 2% from the hero bottom. */
export const HERO_TOY_PLATFORM = {
  bottom: {
    mobile: '2%',
    tablet: '2%',
    desktop: '2%',
  },
  insetX: {
    mobile: '3%',
    tablet: '4%',
    desktop: '5%',
  },
  gap: {
    mobile: '0.45rem',
    tablet: '0.7rem',
    desktop: '0.85rem',
  },
} as const;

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
    width: { desktop: 340, tablet: 300, mobile: 260 },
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
    width: { desktop: 320, tablet: 280, mobile: 248 },
  },
  {
    id: 'train',
    title: 'Premium Train',
    image: `${HERO_TOY_ASSET_BASE}/train.webp`,
    href: '/collections/trains',
    category: 'Vehicles',
    animationType: 'train',
    desktopScale: 1.1,
    mobileScale: 1.08,
    order: 3,
    mobileVisible: true,
    width: { desktop: 380, tablet: 330, mobile: 280 },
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
    width: { desktop: 330, tablet: 290, mobile: 256 },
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
    width: { desktop: 300, tablet: 260, mobile: 190 },
  },
  {
    id: 'football',
    title: 'Match Football',
    image: `${HERO_TOY_ASSET_BASE}/football.webp`,
    href: '/collections/sports-toys',
    category: 'Sports Toys',
    animationType: 'football',
    desktopScale: 0.94,
    mobileScale: 0.9,
    order: 6,
    mobileVisible: false,
    width: { desktop: 220, tablet: 190, mobile: 140 },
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
    width: { desktop: 340, tablet: 290, mobile: 210 },
  },
  {
    id: 'dinosaur',
    title: 'Mighty Dinosaur',
    image: `${HERO_TOY_ASSET_BASE}/dinosaur.webp`,
    href: '/collections/little-explorers',
    category: 'Explorers',
    animationType: 'dinosaur',
    desktopScale: 1.04,
    mobileScale: 1,
    order: 8,
    mobileVisible: false,
    width: { desktop: 360, tablet: 310, mobile: 220 },
  },
] as const;

export function getHeroToys(): readonly HeroToyConfig[] {
  return HERO_TOYS_V1;
}

export function getHeroToyById(id: string): HeroToyConfig | undefined {
  return getHeroToys().find((toy) => toy.id === id);
}
