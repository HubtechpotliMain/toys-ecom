export type DiscoveryDimensionType =
  | 'age'
  | 'interest'
  | 'skill'
  | 'character'
  | 'occasion'
  | 'budget'
  | 'trending'
  | 'room'
  | 'premium';

export interface DiscoveryDimensionNavItem {
  id: string;
  type: DiscoveryDimensionType;
  slug: string;
  name: string;
  icon: string | null;
  imageUrl: string | null;
  emoji?: string;
}

export interface DiscoveryNavTree {
  age: DiscoveryDimensionNavItem[];
  interest: DiscoveryDimensionNavItem[];
  occasion: DiscoveryDimensionNavItem[];
  budget: DiscoveryDimensionNavItem[];
  trending: DiscoveryDimensionNavItem[];
}

export interface DiscoveryFaqItem {
  question: string;
  answer: string;
}

export interface DiscoveryDimensionDetail {
  id: string;
  type: DiscoveryDimensionType;
  slug: string;
  name: string;
  description: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  buyingGuide: string | null;
  faq: DiscoveryFaqItem[];
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalPath: string | null;
  metadata: Record<string, unknown> | null;
}

export interface DiscoveryLandingPayload {
  dimension: DiscoveryDimensionDetail;
  products: import('./product-view').SearchView[];
  meta: { page: number; limit: number; total: number };
}

export type CollectionType = 'manual' | 'rule_based' | 'trending' | 'festival' | 'marketing';

export interface CollectionRules {
  priceMin?: number;
  priceMax?: number;
  ageMin?: number;
  ageMax?: number;
  tagSlugs?: string[];
}
