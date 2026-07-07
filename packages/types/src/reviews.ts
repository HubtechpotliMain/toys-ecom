import { z } from 'zod';

export const reviewSortValues = ['newest', 'oldest', 'helpful', 'rating_desc', 'rating_asc'] as const;
export type ReviewSort = (typeof reviewSortValues)[number];

export interface ReviewListQuery {
  page?: number;
  limit?: number;
  sort?: ReviewSort;
  rating?: number;
  verified?: boolean;
  withPhotos?: boolean;
  search?: string;
}

export interface ReviewListMeta {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface ProductReviewItem {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  isAnonymous?: boolean;
  createdAt: string;
  authorName: string | null;
  images: string[];
  helpfulCount?: number;
  userVote?: boolean | null;
}

export interface ReviewListResponse {
  data: ProductReviewItem[];
  meta: ReviewListMeta;
}

export const createReviewSchema = z.object({
  productId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(255).optional(),
  comment: z.string().min(10).max(5000),
  imageUrls: z.array(z.string().url()).max(5).optional(),
  isAnonymous: z.boolean().optional(),
});

export const updateReviewSchema = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  title: z.string().max(255).optional(),
  comment: z.string().min(10).max(5000).optional(),
  imageUrls: z.array(z.string().url()).max(5).optional(),
});

export const reviewVoteSchema = z.object({
  helpful: z.boolean(),
});

export const reportReviewSchema = z.object({
  reason: z.string().min(5).max(500),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
export type ReviewVoteInput = z.infer<typeof reviewVoteSchema>;
export type ReportReviewInput = z.infer<typeof reportReviewSchema>;
