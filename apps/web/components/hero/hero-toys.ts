/**
 * Hero World of Toys — Version 1.0
 * Mobile: 4 toys · Desktop/tablet: all 8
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
  /** Mobile shows exactly four */
  mobileVisible: boolean;
  width: { desktop: number; tablet: number; mobile: number };
}

/** Low at the hero bottom — neeche, no lift. */
export const HERO_TOY_PLATFORM = {
  bottom: {
    mobile: '5.5%',
    tablet: '6%',
    desktop: '6.5%',
  },
  insetX: {
    mobile: '4%',
    tablet: '5%',
    desktop: '6%',
  },
  gap: {
    mobile: '0.5rem',
    tablet: '0.75rem',
    desktop: '0.9rem',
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
    width: { desktop: 168, tablet: 148, mobile: 148 },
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
    width: { desktop: 158, tablet: 140, mobile: 140 },
  },
  {
    id: 'train',
    title: 'Premium Train',
    image: `${HERO_TOY_ASSET_BASE}/train.webp`,
    href: '/collections/trains',
    category: 'Vehicles',
    animationType: 'train',
    desktopScale: 1.06,
    mobileScale: 1.06,
    order: 3,
    mobileVisible: true,
    width: { desktop: 188, tablet: 164, mobile: 160 },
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
    width: { desktop: 164, tablet: 144, mobile: 144 },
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
    width: { desktop: 152, tablet: 132, mobile: 104 },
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
    width: { desktop: 112, tablet: 96, mobile: 78 },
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
    width: { desktop: 168, tablet: 146, mobile: 112 },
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
    width: { desktop: 176, tablet: 152, mobile: 120 },
  },
] as const;

export function getHeroToys(): readonly HeroToyConfig[] {
  return HERO_TOYS_V1;
}

export function getHeroToyById(id: string): HeroToyConfig | undefined {
  return getHeroToys().find((toy) => toy.id === id);
}
