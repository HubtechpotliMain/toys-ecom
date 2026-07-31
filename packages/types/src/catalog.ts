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
  brandId: z.string().uuid({ message: 'Brand is required' }),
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

const optionalImageUrl = z
  .union([z.string().max(2000), z.literal(''), z.null()])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

export const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .union([z.string().min(1).max(255), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === undefined ? undefined : v)),
  description: z.string().max(5000).optional().nullable(),
  imageUrl: optionalImageUrl,
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  parentId: z
    .union([z.string().uuid(), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  metaTitle: z.string().max(255).optional().nullable(),
  metaDescription: z.string().max(500).optional().nullable(),
});

export const updateCategorySchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z
    .union([z.string().min(1).max(255), z.literal('')])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  description: z.string().max(5000).optional().nullable(),
  imageUrl: optionalImageUrl,
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  parentId: z
    .union([z.string().uuid(), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  metaTitle: z.string().max(255).optional().nullable(),
  metaDescription: z.string().max(500).optional().nullable(),
});

export const createSubcategorySchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .union([z.string().min(1).max(255), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === undefined ? undefined : v)),
  description: z.string().max(5000).optional().nullable(),
  imageUrl: optionalImageUrl,
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export const updateSubcategorySchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z
    .union([z.string().min(1).max(255), z.literal('')])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  description: z.string().max(5000).optional().nullable(),
  imageUrl: optionalImageUrl,
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

export const reorderCategoriesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        sortOrder: z.coerce.number().int().min(0),
      }),
    )
    .min(1),
});

export const createBrandSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .union([z.string().min(1).max(255), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === undefined ? undefined : v)),
  description: z.string().max(5000).optional().nullable(),
  logoUrl: optionalImageUrl,
  logoDarkUrl: optionalImageUrl,
  logoLightUrl: optionalImageUrl,
  bannerUrl: optionalImageUrl,
  brandColor: z.string().max(32).optional().nullable(),
  categoryBadge: z.string().max(40).optional().nullable(),
  isOfficialPartner: z.boolean().default(false),
  showOnHomepage: z.boolean().default(false),
  websiteUrl: z
    .union([z.string().url().max(2000), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
  metaTitle: z.string().max(255).optional().nullable(),
  metaDescription: z.string().max(500).optional().nullable(),
});

export const updateBrandSchema = createBrandSchema.partial();

export const reorderBrandsSchema = reorderCategoriesSchema;

export type CreateBrandInput = z.infer<typeof createBrandSchema>;
export type UpdateBrandInput = z.infer<typeof updateBrandSchema>;
export type ReorderBrandsInput = z.infer<typeof reorderBrandsSchema>;

export interface AdminBrandListItem {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  websiteUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
  updatedAt: string | Date;
}

export interface AdminBrandDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  logoLightUrl: string | null;
  bannerUrl: string | null;
  brandColor: string | null;
  categoryBadge: string | null;
  isOfficialPartner: boolean;
  showOnHomepage: boolean;
  websiteUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  productCount: number;
}

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateSubcategoryInput = z.infer<typeof createSubcategorySchema>;
export type UpdateSubcategoryInput = z.infer<typeof updateSubcategorySchema>;
export type ReorderCategoriesInput = z.infer<typeof reorderCategoriesSchema>;

export interface AdminCategoryListItem {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  isFeatured: boolean;
  parentId: string | null;
  parentName: string | null;
  productCount: number;
  updatedAt: string | Date;
}

export interface AdminSubcategoryItem {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface AdminCategoryDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  isFeatured: boolean;
  parentId: string | null;
  parentName: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  productCount: number;
  subcategories: AdminSubcategoryItem[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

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
