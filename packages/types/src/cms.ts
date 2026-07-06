import { z } from 'zod';

export const createBannerSchema = z.object({
  title: z.string().min(1).max(255),
  imageUrl: z.string().url(),
  linkUrl: z.string().url().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const createBlogSchema = z.object({
  title: z.string().min(1).max(255),
  slug: z.string().min(1).max(255).optional(),
  content: z.string().min(1),
  excerpt: z.string().max(500).optional(),
  coverImageUrl: z.string().url().optional(),
  isPublished: z.boolean().default(false),
  tagIds: z.array(z.string().uuid()).optional(),
});

export const contactSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  subject: z.string().min(5).max(255),
  message: z.string().min(10).max(5000),
});

export const newsletterSchema = z.object({
  email: z.string().email(),
});

export const createReviewSchema = z.object({
  productId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(255).optional(),
  comment: z.string().min(10).max(2000),
});

export type CreateBannerInput = z.infer<typeof createBannerSchema>;
export type CreateBlogInput = z.infer<typeof createBlogSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
