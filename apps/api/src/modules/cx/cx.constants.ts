/** Document 016 — Customer Experience Platform constants */

export const CX_EVENT_TYPES = [
  'product.viewed',
  'category.viewed',
  'wishlist.added',
  'wishlist.removed',
  'wishlist.shared',
  'cart.item_added',
  'cart.item_removed',
  'product.purchased',
  'search.performed',
  'recommendation.clicked',
  'recommendation.impressed',
  'gift_finder.used',
  'compare.updated',
  'preferences.updated',
  'assistant.used',
  'collection.viewed',
  'brand.viewed',
] as const;

export type CxEventType = (typeof CX_EVENT_TYPES)[number];

export const CX_BROWSE_ENTITY_TYPES = [
  'product',
  'category',
  'brand',
  'collection',
  'search',
] as const;

export type CxBrowseEntityType = (typeof CX_BROWSE_ENTITY_TYPES)[number];

export const CX_RECOMMENDATION_STRATEGIES = [
  'frequently_bought_together',
  'also_bought',
  'you_may_also_like',
  'trending',
  'recently_viewed',
  'based_on_wishlist',
  'based_on_cart',
  'based_on_search',
  'ai_recommendations',
  'festival_picks',
  'seasonal',
  'continue_shopping',
  'new_arrivals',
  'best_sellers',
  'budget_picks',
  'premium_picks',
  'learning_toys',
  'stem',
  'age_based',
] as const;

export type CxRecommendationStrategy = (typeof CX_RECOMMENDATION_STRATEGIES)[number];

export const CX_HOMEPAGE_SECTIONS = [
  'hero',
  'recommended_categories',
  'continue_shopping',
  'trending',
  'recently_viewed',
  'new_arrivals',
  'exclusive_offers',
  'recommended_brands',
  'recommended_collections',
  'based_on_wishlist',
] as const;

export type CxHomepageSection = (typeof CX_HOMEPAGE_SECTIONS)[number];

export const CX_RULE_TYPES = [
  'homepage_section',
  'recommendation',
  'smart_collection',
  'banner',
  'loyalty',
] as const;

export const CX_COMPARE_MAX_ITEMS = 4;
export const CX_BROWSE_HISTORY_LIMIT = 50;
export const CX_RECENT_SEARCH_LIMIT = 20;
export const CX_PROFILE_CACHE_TTL = 300;

/** Engagement score deltas per event (configurable via experience rules later) */
export const CX_ENGAGEMENT_WEIGHTS: Record<string, number> = {
  'product.viewed': 1,
  'category.viewed': 1,
  'wishlist.added': 3,
  'cart.item_added': 4,
  'cart.item_removed': 1,
  'product.purchased': 10,
  'search.performed': 2,
  'recommendation.clicked': 2,
  'gift_finder.used': 3,
  'compare.updated': 2,
  'assistant.used': 2,
};

export function clampScore(n: number, max = 1000): number {
  return Math.max(0, Math.min(max, Math.round(n)));
}
