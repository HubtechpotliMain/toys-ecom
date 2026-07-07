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

export type CreateBannerInput = z.infer<typeof createBannerSchema>;
export type CreateBlogInput = z.infer<typeof createBlogSchema>;
export type ContactInput = z.infer<typeof contactSchema>;

export interface HeroSection {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  ctaText: string | null;
  ctaLink: string | null;
}

export interface FeaturedReview {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  createdAt: string;
  authorName: string | null;
  productName: string;
  productSlug: string;
}

export interface HomepageData {
  banners: Array<{
    id: string;
    title: string;
    imageUrl: string;
    mobileImageUrl: string | null;
    linkUrl: string | null;
  }>;
  hero: HeroSection[];
  sections: Array<{ id: string; type: string; title: string | null; config: string }>;
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
    productCount: number;
  }>;
  brands: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    logoUrl: string | null;
  }>;
  collections: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
  }>;
  featuredProducts: import('./catalog').ProductListItem[];
  bestSellers: import('./catalog').ProductListItem[];
  newArrivals: import('./catalog').ProductListItem[];
  trendingProducts: import('./catalog').ProductListItem[];
  featuredReviews: FeaturedReview[];
  announcements: string[];
}
