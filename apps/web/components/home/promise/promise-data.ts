export type PromisePlatform = {
  id: string;
  platform: string;
  title: string;
  description: string;
  href: string;
  linkLabel: string;
  icon: PromiseIconId;
};

export type PromiseStat = {
  value: string;
  label: string;
};

export type PromiseJourneyStep = {
  id: string;
  label: string;
};

export type PromiseIconId =
  | 'quality'
  | 'safe'
  | 'delivery'
  | 'returns'
  | 'support'
  | 'curated';

export const PROMISE_COPY = {
  eyebrow: 'Station Promise',
  heading: 'The Khilona Junction Promise',
  subtitle:
    'Every toy we deliver is carefully chosen, safely packed and backed by people who care.',
  ctaHeading: 'Ready to Start Your Next Adventure?',
  ctaLabel: 'Shop Toys',
  ctaHref: '/explore',
} as const;

export const PROMISE_STATS: PromiseStat[] = [
  { value: '50+', label: 'Trusted Brands' },
  { value: '10,000+', label: 'Happy Families' },
  { value: '5,000+', label: 'Premium Toys' },
  { value: '4.9★', label: 'Customer Rating' },
];

export const PROMISE_PLATFORMS: PromisePlatform[] = [
  {
    id: 'quality',
    platform: 'Platform 01',
    title: 'Premium Quality',
    description: 'Curated toys from trusted brands only.',
    href: '/explore',
    linkLabel: 'Learn more',
    icon: 'quality',
  },
  {
    id: 'safe',
    platform: 'Platform 02',
    title: 'Safe & Authentic',
    description: 'Certified toys. No counterfeits.',
    href: '/about',
    linkLabel: 'Learn more',
    icon: 'safe',
  },
  {
    id: 'delivery',
    platform: 'Platform 03',
    title: 'Express Delivery',
    description: 'Fast nationwide shipping on most orders.',
    href: '/shipping-policy',
    linkLabel: 'Learn more',
    icon: 'delivery',
  },
  {
    id: 'returns',
    platform: 'Platform 04',
    title: 'Easy Returns',
    description: 'Hassle-free exchanges when play plans change.',
    href: '/returns',
    linkLabel: 'Learn more',
    icon: 'returns',
  },
  {
    id: 'support',
    platform: 'Platform 05',
    title: 'Parent Support',
    description: 'Real people helping families every day.',
    href: '/support',
    linkLabel: 'Learn more',
    icon: 'support',
  },
  {
    id: 'curated',
    platform: 'Platform 06',
    title: 'Curated Collection',
    description: 'Only carefully selected toys make the cut.',
    href: '/brands',
    linkLabel: 'Learn more',
    icon: 'curated',
  },
];

export const PROMISE_JOURNEY: PromiseJourneyStep[] = [
  { id: 'choose', label: 'Choose' },
  { id: 'packed', label: 'Packed' },
  { id: 'checked', label: 'Quality Checked' },
  { id: 'delivery', label: 'Express Delivery' },
  { id: 'play', label: 'Happy Playtime' },
];
