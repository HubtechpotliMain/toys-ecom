export type PromisePlatform = {
  id: string;
  title: string;
  description: string;
  icon: PromiseIconId;
};

export type PromiseStat = {
  value: string;
  label: string;
  icon: PromiseStatIconId;
};

export type PromiseIconId =
  | 'quality'
  | 'safe'
  | 'delivery'
  | 'returns'
  | 'support'
  | 'curated';

export type PromiseStatIconId = 'brands' | 'families' | 'toys' | 'rating';

export const PROMISE_COPY = {
  eyebrow: 'Station Promise',
  heading: 'The Khilona Junction Promise',
  subtitle:
    'Every toy we deliver is carefully chosen, safely packed and backed by people who care.',
  ctaHeading: 'Ready for Your Next Adventure?',
  ctaSubtitle: 'Explore thousands of toys trusted by families across India.',
  ctaLabel: 'Shop Toys',
  ctaHref: '/explore',
} as const;

export const PROMISE_STATS: PromiseStat[] = [
  { value: '50+', label: 'Trusted Brands', icon: 'brands' },
  { value: '10,000+', label: 'Happy Families', icon: 'families' },
  { value: '5,000+', label: 'Premium Toys', icon: 'toys' },
  { value: '4.9★', label: 'Customer Rating', icon: 'rating' },
];

export const PROMISE_PLATFORMS: PromisePlatform[] = [
  {
    id: 'quality',
    title: 'Premium Quality',
    description: 'Every toy is carefully selected from trusted brands.',
    icon: 'quality',
  },
  {
    id: 'safe',
    title: 'Safe & Authentic',
    description: 'Certified toys only — never counterfeits.',
    icon: 'safe',
  },
  {
    id: 'delivery',
    title: 'Fast Delivery',
    description: 'Express shipping that reaches families nationwide.',
    icon: 'delivery',
  },
  {
    id: 'returns',
    title: 'Easy Returns',
    description: 'Hassle-free exchanges when play plans change.',
    icon: 'returns',
  },
  {
    id: 'support',
    title: 'Parent Support',
    description: 'Real people helping families every day.',
    icon: 'support',
  },
  {
    id: 'curated',
    title: 'Curated Collection',
    description: 'Only carefully selected toys make the cut.',
    icon: 'curated',
  },
];
