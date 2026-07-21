export const CMS_PAGE_TYPES = [
  'homepage',
  'landing',
  'category',
  'brand',
  'collection',
  'blog',
  'campaign',
  'gift_guide',
  'about',
  'contact',
  'policy',
  'careers',
  'faq',
  'custom',
  'coming_soon',
  'error_404',
] as const;

export const CMS_PAGE_STATUSES = [
  'draft',
  'review',
  'approved',
  'scheduled',
  'published',
  'archived',
] as const;

export const CMS_WORKFLOW_TRANSITIONS: Record<string, string[]> = {
  draft: ['review', 'published'],
  review: ['draft', 'approved'],
  approved: ['scheduled', 'published', 'draft'],
  scheduled: ['published', 'draft'],
  published: ['archived', 'draft'],
  archived: ['draft'],
};

export const CMS_MENU_LOCATIONS = [
  'header',
  'footer',
  'mega',
  'sidebar',
  'mobile',
] as const;

export const CMS_WIDGET_TYPES = [
  'announcement_bar',
  'offer_banner',
  'promo_strip',
  'countdown',
  'recently_viewed',
  'trending_products',
  'best_sellers',
  'newsletter',
  'social_feed',
] as const;

export type CmsPageType = (typeof CMS_PAGE_TYPES)[number];
export type CmsPageStatus = (typeof CMS_PAGE_STATUSES)[number];

export interface CmsBlockVisibility {
  desktop?: boolean;
  tablet?: boolean;
  mobile?: boolean;
  /** Marketing segment slugs — empty/undefined = everyone (14.4) */
  segmentSlugs?: string[];
}

export interface CmsBlockLayout {
  padding?: string;
  background?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'full';
  columns?: number;
}

export interface CmsPageBlock {
  id: string;
  componentKey: string;
  props: Record<string, unknown>;
  visibility?: CmsBlockVisibility;
  layout?: CmsBlockLayout;
  /** Nested blocks for layout containers (Phase 14.2) */
  children?: CmsPageBlock[];
  sortOrder: number;
}

export const CMS_LOCALES = ['en', 'hi', 'ta', 'te', 'bn', 'mr'] as const;
export type CmsLocale = (typeof CMS_LOCALES)[number];

export const CMS_TRANSLATION_STATUSES = [
  'draft',
  'in_progress',
  'review',
  'published',
] as const;

export interface ComponentDefinition {
  key: string;
  label: string;
  category: 'section' | 'widget' | 'layout' | 'content';
  description: string;
  propSchema: Record<string, { type: string; required?: boolean; default?: unknown }>;
  phase: string;
}
