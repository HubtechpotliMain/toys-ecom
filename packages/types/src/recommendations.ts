import { z } from 'zod';
import type { ProductListItem } from './catalog';

export const RECOMMENDATION_BLOCKS = [
  'also_bought',
  'frequently_bought_together',
  'related',
  'similar_category',
  'same_brand',
  'same_age',
  'same_collection',
  'price_range',
  'trending',
  'best_sellers',
  'recently_viewed',
  'continue_shopping',
  'new_arrivals',
  'featured',
  'discounted',
  'festival_picks',
] as const;

export type RecommendationBlock = (typeof RECOMMENDATION_BLOCKS)[number];

export interface RecommendationRequest {
  block: RecommendationBlock;
  productId?: string;
  limit?: number;
}

export interface RecommendationResponse {
  block: RecommendationBlock;
  products: ProductListItem[];
}

export const recommendationQuerySchema = z.object({
  productId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(24).optional(),
});
