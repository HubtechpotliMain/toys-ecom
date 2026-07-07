import { z } from 'zod';

export const productFilterSchema = z.object({
  category: z.string().optional(),
  brand: z.string().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'popular']).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
  q: z.string().optional(),
  age: z.string().optional(),
  dimension: z.string().optional(),
});

export const createProductSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  shortDescription: z.string().max(500).optional(),
  categoryId: z.string().uuid(),
  subcategoryId: z.string().uuid().optional(),
  brandId: z.string().uuid().optional(),
  basePrice: z.number().positive(),
  compareAtPrice: z.number().positive().optional(),
  hsnCode: z.string().optional(),
  gstRate: z.number().min(0).max(100).default(18),
  isActive: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  metaTitle: z.string().optional(),
  metaDescription: z.string().optional(),
});

export type ProductFilter = z.infer<typeof productFilterSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  basePrice: string;
  compareAtPrice: string | null;
  imageUrl: string | null;
  brandName: string | null;
  isFeatured: boolean;
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  shortDescription: string | null;
  variants: ProductVariant[];
  images: ProductImage[];
  metaTitle: string | null;
  metaDescription: string | null;
  isActive?: boolean;
  status?: string;
}

export interface ProductVariant {
  id: string;
  sku: string;
  price: string;
  compareAtPrice?: string | null;
  mrp?: string | null;
  costPrice?: string | null;
  attributes: Record<string, string>;
  inStock: boolean;
}

export interface ProductImage {
  id: string;
  url: string;
  alt: string | null;
  sortOrder: number;
}
