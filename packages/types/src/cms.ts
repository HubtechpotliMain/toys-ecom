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

export const shopByCategoryConfigSchema = z.object({
  enabled: z.boolean().default(true),
  heading: z.string().min(1).max(120).default('Shop by Category'),
  subtitle: z
    .string()
    .max(300)
    .default('Choose your next destination and discover toys for every imagination.'),
  maxCategories: z.coerce.number().int().min(1).max(20).default(10),
  desktopColumns: z.coerce.number().int().min(2).max(6).default(5),
  tabletColumns: z.coerce.number().int().min(2).max(5).default(4),
  mobileColumns: z.coerce.number().int().min(2).max(4).default(3),
  padding: z.string().max(80).default('py-16 md:py-24'),
  background: z.string().max(80).default('bg-background'),
});

export const replaceShopByCategorySchema = z.object({
  config: shopByCategoryConfigSchema,
  categoryIds: z.array(z.string().uuid()).max(20),
});

export type CreateBannerInput = z.infer<typeof createBannerSchema>;
export type CreateBlogInput = z.infer<typeof createBlogSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
export type ShopByCategoryConfig = z.infer<typeof shopByCategoryConfigSchema>;
export type ReplaceShopByCategoryInput = z.infer<typeof replaceShopByCategorySchema>;

export const DEFAULT_SHOP_BY_CATEGORY_CONFIG: ShopByCategoryConfig = {
  enabled: true,
  heading: 'Shop by Category',
  subtitle: 'Choose your next destination and discover toys for every imagination.',
  maxCategories: 10,
  desktopColumns: 5,
  tabletColumns: 4,
  mobileColumns: 3,
  padding: 'py-16 md:py-24',
  background: 'bg-background',
};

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

export interface HomepageCategoryItem {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  productCount: number;
  sortOrder: number;
}

export interface ShopByCategoryPayload extends ShopByCategoryConfig {
  categories: HomepageCategoryItem[];
}

export interface AdminShopByCategoryCategory {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  productCount: number;
  selected: boolean;
  sortOrder: number | null;
}

export interface AdminShopByCategoryPayload {
  sectionId: string | null;
  config: ShopByCategoryConfig;
  categories: AdminShopByCategoryCategory[];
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
  shopByCategory: ShopByCategoryPayload | null;
}
