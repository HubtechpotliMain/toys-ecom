export type PromiseAccent = {
  /** Solid accent for borders / icon fill */
  solid: string;
  /** Soft tint for icon circle / hover glow */
  soft: string;
  /** Glow rgba for hover */
  glow: string;
};

export type PromisePlatform = {
  id: string;
  station: string;
  titleLine1: string;
  titleLine2: string;
  description: string;
  checks: [string, string];
  icon: PromiseIconId;
  accent: PromiseAccent;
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
    station: 'Quality Station',
    titleLine1: 'Premium',
    titleLine2: 'Quality',
    description: 'Handpicked toys from brands parents trust.',
    checks: ['Trusted Brands', 'Safety Tested'],
    icon: 'quality',
    accent: {
      solid: '#C9A227',
      soft: '#FFF6D6',
      glow: 'rgba(201,162,39,0.28)',
    },
  },
  {
    id: 'safe',
    station: 'Safety Station',
    titleLine1: 'Safe &',
    titleLine2: 'Authentic',
    description: 'Genuine products with verified safety standards.',
    checks: ['Safety Tested', 'Genuine Products'],
    icon: 'safe',
    accent: {
      solid: '#059669',
      soft: '#ECFDF5',
      glow: 'rgba(5,150,105,0.28)',
    },
  },
  {
    id: 'delivery',
    station: 'Express Station',
    titleLine1: 'Fast',
    titleLine2: 'Delivery',
    description: 'Packed with care and shipped quickly across India.',
    checks: ['Fast Dispatch', 'Nationwide'],
    icon: 'delivery',
    accent: {
      solid: '#1D4ED8',
      soft: '#EFF6FF',
      glow: 'rgba(29,78,216,0.26)',
    },
  },
  {
    id: 'returns',
    station: 'Return Station',
    titleLine1: 'Easy',
    titleLine2: 'Returns',
    description: 'Simple exchanges if plans change.',
    checks: ['Hassle-free', 'Easy Process'],
    icon: 'returns',
    accent: {
      solid: '#EA580C',
      soft: '#FFF7ED',
      glow: 'rgba(234,88,12,0.26)',
    },
  },
  {
    id: 'support',
    station: 'Care Station',
    titleLine1: 'Parent',
    titleLine2: 'Support',
    description: 'Friendly experts ready to help every day.',
    checks: ['Real People', 'Family First'],
    icon: 'support',
    accent: {
      solid: '#E11D48',
      soft: '#FFF1F2',
      glow: 'rgba(225,29,72,0.24)',
    },
  },
  {
    id: 'curated',
    station: 'Discovery Station',
    titleLine1: 'Curated',
    titleLine2: 'Collection',
    description: "Only toys we'd proudly recommend to our own families.",
    checks: ['Hand Selected', 'Parent Approved'],
    icon: 'curated',
    accent: {
      solid: '#7C3AED',
      soft: '#F5F3FF',
      glow: 'rgba(124,58,237,0.26)',
    },
  },
];
