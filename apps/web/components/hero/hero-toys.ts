/**
 * Local asset root — must match `apps/web/public/Toys` exactly.
 * Linux/Vercel is case-sensitive; `/toys/` will 404.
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

export interface HeroToyPosition {
  /** Distance from left edge of the hero */
  left: string;
  /** Distance from bottom — platform floor alignment */
  bottom: string;
  /** Local stacking within the showcase */
  z?: number;
}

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
  /** Base image width before scale (px) */
  width: { desktop: number; tablet: number; mobile: number };
  position: {
    desktop: HeroToyPosition;
    tablet: HeroToyPosition;
    mobile: HeroToyPosition;
  };
}

/**
 * Staggered platform composition — not a straight row.
 * Train stays largest; football stays among the smallest.
 */
const HERO_TOYS_V1: readonly HeroToyConfig[] = [
  {
    id: 'train',
    title: 'Premium Train',
    image: `${HERO_TOY_ASSET_BASE}/train.webp`,
    href: '/collections/trains',
    category: 'Vehicles',
    animationType: 'train',
    desktopScale: 1,
    mobileScale: 0.9,
    order: 1,
    mobileVisible: true,
    width: { desktop: 168, tablet: 140, mobile: 112 },
    position: {
      desktop: { left: '46%', bottom: '11%', z: 5 },
      tablet: { left: '42%', bottom: '13%', z: 5 },
      mobile: { left: '38%', bottom: '12%', z: 5 },
    },
  },
  {
    id: 'car',
    title: 'Sports Car',
    image: `${HERO_TOY_ASSET_BASE}/car.webp`,
    href: '/collections/speed-garage',
    category: 'Vehicles',
    animationType: 'car',
    desktopScale: 0.92,
    mobileScale: 0.88,
    order: 2,
    mobileVisible: true,
    width: { desktop: 128, tablet: 110, mobile: 96 },
    position: {
      desktop: { left: '14%', bottom: '14%', z: 4 },
      tablet: { left: '8%', bottom: '15%', z: 4 },
      mobile: { left: '6%', bottom: '14%', z: 4 },
    },
  },
  {
    id: 'teddy',
    title: 'Classic Teddy',
    image: `${HERO_TOY_ASSET_BASE}/teddy.webp`,
    href: '/collections/soft-toys',
    category: 'Soft Toys',
    animationType: 'teddy',
    desktopScale: 0.88,
    mobileScale: 0.85,
    order: 3,
    mobileVisible: true,
    width: { desktop: 112, tablet: 96, mobile: 88 },
    position: {
      desktop: { left: '28%', bottom: '9%', z: 3 },
      tablet: { left: '24%', bottom: '10%', z: 3 },
      mobile: { left: '58%', bottom: '9%', z: 3 },
    },
  },
  {
    id: 'robot',
    title: 'Explorer Robot',
    image: `${HERO_TOY_ASSET_BASE}/robot.webp`,
    href: '/collections/stem-toys',
    category: 'STEM Toys',
    animationType: 'robot',
    desktopScale: 0.9,
    mobileScale: 0.86,
    order: 4,
    mobileVisible: true,
    width: { desktop: 118, tablet: 100, mobile: 90 },
    position: {
      desktop: { left: '68%', bottom: '13%', z: 4 },
      tablet: { left: '66%', bottom: '14%', z: 4 },
      mobile: { left: '78%', bottom: '13%', z: 4 },
    },
  },
  {
    id: 'blocks',
    title: 'Building Blocks',
    image: `${HERO_TOY_ASSET_BASE}/blocks.webp`,
    href: '/collections/creative-builders',
    category: 'Builders',
    animationType: 'blocks',
    desktopScale: 0.86,
    mobileScale: 0.8,
    order: 5,
    mobileVisible: false,
    width: { desktop: 108, tablet: 92, mobile: 80 },
    position: {
      desktop: { left: '58%', bottom: '8%', z: 2 },
      tablet: { left: '54%', bottom: '9%', z: 2 },
      mobile: { left: '50%', bottom: '8%', z: 2 },
    },
  },
  {
    id: 'football',
    title: 'Match Football',
    image: `${HERO_TOY_ASSET_BASE}/football.webp`,
    href: '/collections/sports-toys',
    category: 'Sports Toys',
    animationType: 'football',
    desktopScale: 0.72,
    mobileScale: 0.7,
    order: 6,
    mobileVisible: false,
    width: { desktop: 72, tablet: 64, mobile: 56 },
    position: {
      desktop: { left: '8%', bottom: '8%', z: 1 },
      tablet: { left: '4%', bottom: '9%', z: 1 },
      mobile: { left: '4%', bottom: '8%', z: 1 },
    },
  },
  {
    id: 'airplane',
    title: 'Sky Flyer',
    image: `${HERO_TOY_ASSET_BASE}/airplane.webp`,
    href: '/collections/vehicles',
    category: 'Vehicles',
    animationType: 'airplane',
    desktopScale: 0.84,
    mobileScale: 0.8,
    order: 7,
    mobileVisible: false,
    width: { desktop: 120, tablet: 100, mobile: 84 },
    position: {
      desktop: { left: '38%', bottom: '6%', z: 2 },
      tablet: { left: '36%', bottom: '7%', z: 2 },
      mobile: { left: '30%', bottom: '6%', z: 2 },
    },
  },
  {
    id: 'dinosaur',
    title: 'Mighty Dinosaur',
    image: `${HERO_TOY_ASSET_BASE}/dinosaur.webp`,
    href: '/collections/little-explorers',
    category: 'Explorers',
    animationType: 'dinosaur',
    desktopScale: 0.9,
    mobileScale: 0.85,
    order: 8,
    mobileVisible: false,
    width: { desktop: 132, tablet: 112, mobile: 96 },
    position: {
      desktop: { left: '78%', bottom: '9%', z: 3 },
      tablet: { left: '78%', bottom: '10%', z: 3 },
      mobile: { left: '72%', bottom: '9%', z: 3 },
    },
  },
] as const;

/** Local V1 source — swap this function later for API / R2 without touching Hero. */
export function getHeroToys(): readonly HeroToyConfig[] {
  return HERO_TOYS_V1;
}

export function getHeroToyById(id: string): HeroToyConfig | undefined {
  return getHeroToys().find((toy) => toy.id === id);
}
