import type { Brand } from '@/lib/api-types';

export interface StationCollection {
  label: string;
  href: string;
}

export interface StationFeatured {
  title: string;
  description: string;
  href: string;
  buttonLabel: string;
  imageUrl?: string;
  /** CSS gradient fallback when no image */
  gradient: string;
}

export interface StationPlatform {
  id: string;
  number: string;
  title: string;
  description: string;
  ctaHref: string;
  ctaLabel: string;
  collections: StationCollection[];
  featured: StationFeatured;
}

const STATION_CORE: Omit<StationPlatform, 'collections'>[] = [
  {
    id: 'little-explorers',
    number: '01',
    title: 'Little Explorers',
    description: 'Discover toys that inspire imagination and gentle wonder.',
    ctaHref: '/explore/age/1-3-years',
    ctaLabel: 'Board Journey',
    featured: {
      title: 'First Steps Platform',
      description: 'Curated for curious minds discovering the world — safe, sensory, and delightful.',
      href: '/explore/age/0-12-months',
      buttonLabel: 'Explore platform',
      gradient: 'linear-gradient(145deg, hsl(200 80% 94%) 0%, hsl(33 90% 92%) 100%)',
    },
  },
  {
    id: 'creative-builders',
    number: '02',
    title: 'Creative Builders',
    description: 'Engineer worlds, stack ideas, and build confidence brick by brick.',
    ctaHref: '/explore/interest/stem-learning',
    ctaLabel: 'Board Journey',
    featured: {
      title: 'Build & Imagine',
      description: 'From LEGO masterpieces to STEM kits — where creativity meets construction.',
      href: '/explore/interest/stem-learning',
      buttonLabel: 'Start building',
      gradient: 'linear-gradient(145deg, hsl(33 100% 94%) 0%, hsl(25 95% 88%) 100%)',
    },
  },
  {
    id: 'collectors-club',
    number: '03',
    title: 'Collectors Club',
    description: 'For those who chase rare finds and display their passion with pride.',
    ctaHref: '/explore/interest/collectibles',
    ctaLabel: 'Board Journey',
    featured: {
      title: "The Collector's Platform",
      description: 'Anime, Funko, Marvel, and limited editions — curated for serious collectors.',
      href: '/explore/interest/collectibles',
      buttonLabel: 'View collection',
      gradient: 'linear-gradient(145deg, hsl(270 40% 96%) 0%, hsl(220 50% 94%) 100%)',
    },
  },
  {
    id: 'speed-garage',
    number: '04',
    title: 'Speed Garage',
    description: 'Race, rev, and collect machines built for adrenaline and precision.',
    ctaHref: '/explore/interest/cars-vehicles',
    ctaLabel: 'Board Journey',
    featured: {
      title: 'Full Throttle',
      description: 'Hot Wheels, RC cars, and die-cast legends — speed starts here.',
      href: '/explore/interest/cars-vehicles',
      buttonLabel: 'Enter garage',
      gradient: 'linear-gradient(145deg, hsl(210 20% 94%) 0%, hsl(25 80% 90%) 100%)',
    },
  },
  {
    id: 'gift-station',
    number: '05',
    title: 'Gift Station',
    description: 'Arrive with the perfect gift — thoughtful, premium, and ready to delight.',
    ctaHref: '/collections/gift-ideas',
    ctaLabel: 'Board Journey',
    featured: {
      title: 'Gifts That Arrive',
      description: 'Birthday surprises, return gifts, and festive treasures — wrapped in joy.',
      href: '/explore/gift-finder',
      buttonLabel: 'Find a gift',
      gradient: 'linear-gradient(145deg, hsl(45 90% 94%) 0%, hsl(33 85% 90%) 100%)',
    },
  },
  {
    id: 'premium-brands',
    number: '06',
    title: 'Premium Brands',
    description: 'Flagship names trusted by parents and collectors across India.',
    ctaHref: '/brands',
    ctaLabel: 'Board Journey',
    featured: {
      title: 'Brand Boulevard',
      description: 'Khilona Junction, Centy, Ekta, Manku and more — browse every brand we stock.',
      href: '/brands',
      buttonLabel: 'Browse brands',
      gradient: 'linear-gradient(145deg, hsl(220 45% 96%) 0%, hsl(200 30% 94%) 100%)',
    },
  },
];

const STATION_COLLECTIONS: Record<string, StationCollection[]> = {
  'little-explorers': [
    { label: 'Baby Toys', href: '/explore/age/0-12-months' },
    { label: 'Learning Toys', href: '/explore/interest/stem-learning' },
    { label: 'Wooden Toys', href: '/products?category=wooden-toys' },
    { label: 'Montessori', href: '/products?category=montessori' },
    { label: 'Puzzles', href: '/products?category=puzzles' },
  ],
  'creative-builders': [
    { label: 'LEGO', href: '/brands/lego' },
    { label: 'Building Blocks', href: '/products?category=building-blocks' },
    { label: 'STEM', href: '/explore/interest/stem-learning' },
    { label: 'DIY Kits', href: '/products?category=diy-kits' },
  ],
  'collectors-club': [
    { label: 'Anime', href: '/explore/interest/anime' },
    { label: 'Funko', href: '/products?brand=funko' },
    { label: 'Marvel', href: '/products?brand=marvel' },
    { label: 'DC', href: '/products?brand=dc' },
    { label: 'Football', href: '/explore/interest/sports' },
  ],
  'speed-garage': [
    { label: 'Hot Wheels', href: '/brands/hot-wheels' },
    { label: 'RC Cars', href: '/products?category=rc-cars' },
    { label: 'Die-Cast', href: '/products?category=die-cast' },
    { label: 'Racing Sets', href: '/products?category=racing-sets' },
  ],
  'gift-station': [
    // Was: an empty collection, an ignored filter (the whole catalogue) and a 404.
    { label: 'Birthday Gifts', href: '/explore/occasion/birthday-gifts' },
    { label: 'Return Gifts', href: '/explore/occasion/return-gifts' },
    { label: 'Gift Finder', href: '/explore/gift-finder' },
  ],
  'premium-brands': [],
};

export function buildStationDirectory(brands: Brand[] = []): StationPlatform[] {
  const brandLinks: StationCollection[] = brands.slice(0, 8).map((brand) => ({
    label: brand.name,
    href: `/brands/${brand.slug}`,
  }));

  const fallbackBrands: StationCollection[] = [
    { label: 'LEGO', href: '/brands/lego' },
    { label: 'Hot Wheels', href: '/brands/hot-wheels' },
    { label: 'Funskool', href: '/brands/funskool' },
    { label: 'Hasbro', href: '/brands/hasbro' },
    { label: 'Mattel', href: '/brands/mattel' },
  ];

  return STATION_CORE.map((station) => ({
    ...station,
    collections:
      station.id === 'premium-brands'
        ? brandLinks.length > 0
          ? brandLinks
          : fallbackBrands
        : STATION_COLLECTIONS[station.id] ?? [],
  }));
}

