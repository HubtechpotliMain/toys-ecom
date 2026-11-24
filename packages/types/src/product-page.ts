import type { ProductDetail, ProductImage, ProductListItem } from './catalog';
import type { ProductReviewItem } from './reviews';

export type { ProductReviewItem };

export interface ProductVideo {
  id: string;
  url: string;
  thumbnailUrl: string | null;
  title: string | null;
  sortOrder: number;
}

export interface ProductSpecification {
  key: string;
  value: string;
  sortOrder: number;
}

export interface ProductDocument {
  id: string;
  title: string;
  url: string;
  documentType: string;
}

export interface BoxContentItem {
  name: string;
  quantity?: number;
  imageUrl?: string;
}

export interface PdpContent {
  perfectFor?: string[];
  developmentBenefits?: Array<{ title: string; description: string; icon?: string }>;
  sizeComparison?: { label: string; description: string; imageUrl?: string };
  boxContents?: BoxContentItem[];
  parentHighlights?: string[];
  highlights?: Array<{ title: string; description: string; icon?: string }>;
  faqs?: Array<{ question: string; answer: string }>;
}

export interface ProductVariantDetail {
  id: string;
  sku: string;
  price: string;
  compareAtPrice: string | null;
  attributes: Record<string, string>;
  inStock: boolean;
  stockQty: number;
  lowStock: boolean;
  weightGrams: number | null;
  isDefault: boolean;
}

export interface ProductImageDetail extends ProductImage {
  blurHash: string | null;
  width: number | null;
  height: number | null;
  variantId: string | null;
  /** Underlying media asset — stable identity across product-level and variant rows. */
  assetId?: string | null;
  /** Stored renditions (thumbnail/small/medium/large/webp/avif); absent for legacy images. */
  variants?: import('./media-variants').ImageVariantMap | null;
}

export interface BrandRef {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
}

export interface CategoryRef {
  id: string;
  name: string;
  slug: string;
}

export interface CollectionRef {
  id: string;
  name: string;
  slug: string;
}

export interface ReviewSummary {
  averageRating: number;
  reviewCount: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface ProductOffers {
  freeShippingThreshold: number | null;
  coupons: Array<{ code: string; description: string; discountType: string; discountValue: string }>;
}

export interface ProductRelations {
  similar: ProductListItem[];
  alsoBought: ProductListItem[];
  completeTheSet: ProductListItem[];
  ageProgression: ProductListItem[];
}

export interface ProductTrustBullet {
  icon: string;
  title: string;
  description: string;
}

export interface ProductPagePayload extends ProductDetail {
  /** @deprecated Phase 2 — storefront uses StorefrontPdpResponse / PDPView */
  brand: BrandRef | null;
  category: CategoryRef;
  collections: CollectionRef[];
  hsnCode: string | null;
  gstRate: string;
  ageMin: number | null;
  ageMax: number | null;
  safetyCertifications: unknown;
  averageRating: string | null;
  reviewCount: number;
  canonicalUrl: string | null;
  ogImageUrl: string | null;
  variants: ProductVariantDetail[];
  images: ProductImageDetail[];
  videos: ProductVideo[];
  specifications: ProductSpecification[];
  documents: ProductDocument[];
  pdpContent: PdpContent | null;
  offers: ProductOffers;
  trust: ProductTrustBullet[];
  relations: ProductRelations;
  recentlyViewed: ProductListItem[];
  reviewSummary: ReviewSummary;
  reviews: ProductReviewItem[];
  defaultSku: string | null;
  totalWeightGrams: number | null;
  inStock: boolean;
}
