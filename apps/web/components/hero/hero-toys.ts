/**
 * Hero World of Toys — Version 1.0
 * Exactly 4 toys, seated low at the bottom of the hero (passenger platform area).
 * Paths must match `apps/web/public/Toys` (case-sensitive on Vercel).
 */
export const HERO_TOY_ASSET_BASE = '/Toys';

export type HeroToyAnimationType = 'train' | 'car' | 'teddy' | 'robot';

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
  width: { desktop: number; tablet: number; mobile: number };
}

/**
 * Low at the hero bottom — move DOWN (neeche), never lift.
 */
export const HERO_TOY_PLATFORM = {
  bottom: {
    mobile: '5.5%',
    tablet: '6%',
    desktop: '6.5%',
  },
  insetX: {
    mobile: '4%',
    tablet: '8%',
    desktop: '12%',
  },
  gap: {
    mobile: '0.5rem',
    tablet: '1rem',
    desktop: '1.25rem',
  },
} as const;

/** Exactly four toys — mobile + desktop. */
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
    width: { desktop: 210, tablet: 180, mobile: 148 },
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
    width: { desktop: 198, tablet: 170, mobile: 140 },
  },
  {
    id: 'train',
    title: 'Premium Train',
    image: `${HERO_TOY_ASSET_BASE}/train.webp`,
    href: '/collections/trains',
    category: 'Vehicles',
    animationType: 'train',
    desktopScale: 1.08,
    mobileScale: 1.06,
    order: 3,
    width: { desktop: 236, tablet: 200, mobile: 160 },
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
    width: { desktop: 204, tablet: 176, mobile: 144 },
  },
] as const;

export function getHeroToys(): readonly HeroToyConfig[] {
  return HERO_TOYS_V1;
}

export function getHeroToyById(id: string): HeroToyConfig | undefined {
  return getHeroToys().find((toy) => toy.id === id);
}
