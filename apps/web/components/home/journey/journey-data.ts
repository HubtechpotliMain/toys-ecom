export interface JourneyPlatform {
  id: string;
  /** Zero-padded platform number shown as PLATFORM 01 */
  number: string;
  title: string;
  description: string;
  /**
   * Station-board signal line — reinforces the railway metaphor
   * without competing with the title or CTA.
   */
  signal: string;
  ctaLabel: string;
  href: string;
}

export const JOURNEY_PLATFORMS: readonly JourneyPlatform[] = [
  {
    id: 'little-explorers',
    number: '01',
    title: 'Little Explorers',
    description: 'Educational toys and playful learning for curious young minds.',
    signal: 'Now Boarding',
    ctaLabel: 'Board Journey',
    href: '/collections/little-explorers',
  },
  {
    id: 'creative-builders',
    number: '02',
    title: 'Creative Builders',
    description: 'Building blocks, STEM kits and endless creativity.',
    signal: 'Departure · Creativity Never Ends',
    ctaLabel: 'Board Journey',
    href: '/collections/creative-builders',
  },
  {
    id: 'speed-garage',
    number: '03',
    title: 'Speed Garage',
    description: 'Racing cars, RC vehicles and high-speed adventures.',
    signal: 'Now Boarding',
    ctaLabel: 'Board Journey',
    href: '/collections/speed-garage',
  },
  {
    id: 'collectors-club',
    number: '04',
    title: 'Collectors Club',
    description: 'Premium collectibles, anime figures and display treasures.',
    signal: 'Departure · Rare Finds Ahead',
    ctaLabel: 'Board Journey',
    href: '/collections/collectors-club',
  },
] as const;
