import type { CardThumbnail } from './media-variants';
/**
 * Canonical ProductView contract + surface projections.
 *
 * FROZEN as ProductView v1 — no breaking field renames/removals without a v2.
 * Served under API global prefix `/v1`.
 *
 * Base: ProductView (full PIM assembly)
 * Projections (smaller payloads):
 *   PDPView       — storefront PDP + admin preview
 *   SearchView    — search results / PLP
 *   CardView      — rails, wishlist, related
 *   CheckoutView  — cart / checkout line items
 *
 * Never invent parallel product DTOs. Always project from ProductView.
 * Public projections MUST NOT include costPrice.
 */

import type {
  ProductCompliance,
  ProductContent,
  ProductGifting,
  ProductIntelligence,
  ProductMedia,
  ProductSearchMeta,
  ProductSeo,
  PimProductExtension,
} from './pim';
import { resolveVariantThumbnailUrl } from './variant-media';
import type { ProductReviewItem } from './reviews';
import type { ProductListItem } from './catalog';

/** Contract version — bump only with a parallel v2 assembler + routes */
export const PRODUCT_VIEW_CONTRACT_VERSION = '1' as const;

// ── Shared building blocks ───────────────────────────────────────────────────

export interface ProductViewBrand {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
}

export interface ProductViewCategory {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
}

export interface ProductViewPricing {
  sellingPrice: string;
  /**
   * The crossed-out price to show, already resolved: the variant's own MRP, or
   * the product default inherited when the variant has none. Consumers render
   * this directly — the fallback chain lives in `resolveVariantPricing`
   * (@repo/utils), never in a component.
   */
  mrp: string | null;
  /**
   * True when `mrp` was inherited from the product default rather than stored
   * on this variant. The admin editor shows an inherited value as a
   * placeholder, so opening a product and saving cannot silently turn the
   * fallback into stored data.
   */
  mrpInherited?: boolean;
  /** @deprecated Legacy column kept as a read fallback; write `mrp` instead. */
  compareAtPrice: string | null;
  /** Internal/admin only — stripped from public PDPView / SearchView / CheckoutView */
  costPrice?: string | null;
  currency: 'INR';
  gstRate: string;
  hsnCode: string | null;
  offerPrice?: string | null;
  offerStartsAt?: string | null;
  offerEndsAt?: string | null;
  discountPercent?: number | null;
}

export interface ProductViewInventory {
  inStock: boolean;
  quantity: number;
  reservedQuantity?: number;
  lowStock: boolean;
  lowStockThreshold?: number;
  trackInventory: boolean;
  backorders: boolean;
  minOrderQty: number;
  maxOrderQty: number | null;
  warehouseId?: string | null;
}

export interface ProductViewVariant {
  id: string;
  sku: string;
  barcode: string | null;
  /** Manufacturer part number — ProductView v1.1 (ADR-011) */
  mpn?: string | null;
  isDefault: boolean;
  status: 'active' | 'inactive' | 'discontinued';
  attributes: Record<string, string>;
  pricing: ProductViewPricing;
  inventory: ProductViewInventory;
  weightGrams: number | null;
  dimensions?: { lengthCm?: string | null; widthCm?: string | null; heightCm?: string | null };
  images: ProductMedia[];
}

export interface ProductViewAttribute {
  attributeId: string;
  code: string;
  label: string;
  group: string;
  dataType: string;
  unit?: string | null;
  value: unknown;
  filterable: boolean;
}

export interface ProductViewTrustBadge {
  code: string;
  label: string;
  icon?: string;
  source: 'auto' | 'manual';
}

export interface ProductViewReviewSummary {
  averageRating: number;
  reviewCount: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface ProductViewRecommendations {
  related: ProductListItem[];
  frequentlyBoughtTogether: ProductListItem[];
  accessories: ProductListItem[];
  upsell: ProductListItem[];
  crossSell: ProductListItem[];
  sameBrand: ProductListItem[];
  ageProgression: ProductListItem[];
}

export interface ConversionReadiness {
  score: number;
  checks: Array<{ key: string; label: string; ok: boolean }>;
  expectedConversionLabel: 'low' | 'medium' | 'high';
}

/** Full assembled product — admin + assembler source of truth */
export interface ProductView {
  id: string;
  slug: string;
  status: string;
  visibility: string;

  general: {
    name: string;
    shortName?: string | null;
    brand: ProductViewBrand | null;
    category: ProductViewCategory;
    subcategory?: ProductViewCategory | null;
    collectionIds: string[];
    productTypeId?: string | null;
    productTypeCode?: string | null;
    familyId?: string | null;
    flags: {
      featured: boolean;
      trending: boolean;
      newArrival: boolean;
      bestSeller: boolean;
      recommended: boolean;
    };
    ageMin: number | null;
    ageMax: number | null;
    launchAt?: string | null;
    discontinueAt?: string | null;
    shortDescription?: string | null;
    description?: string | null;
  };

  pricing: ProductViewPricing;
  media: ProductMedia[];
  variants: ProductViewVariant[];
  attributes: ProductViewAttribute[];
  specifications: Array<{ key: string; value: string; sortOrder: number; group?: string | null }>;
  content: ProductContent[];
  seo: ProductSeo | null;
  compliance: ProductCompliance | null;
  gifting: ProductGifting | null;
  searchMeta: ProductSearchMeta | null;
  trust: ProductViewTrustBadge[];
  intelligence?: ProductIntelligence | null;
  extension?: PimProductExtension | null;
  conversionReadiness?: ConversionReadiness | null;

  reviews: {
    summary: ProductViewReviewSummary;
    items: ProductReviewItem[];
  };

  recommendations: ProductViewRecommendations;

  updatedAt: string;
  publishedAt?: string | null;
}

/** PDP + admin live preview (desktop/mobile) */
export type PDPView = Pick<
  ProductView,
  | 'id'
  | 'slug'
  | 'status'
  | 'general'
  | 'pricing'
  | 'media'
  | 'variants'
  | 'attributes'
  | 'specifications'
  | 'content'
  | 'seo'
  | 'compliance'
  | 'gifting'
  | 'trust'
  | 'reviews'
  | 'recommendations'
  | 'conversionReadiness'
  | 'updatedAt'
>;

/** Search / collection PLP rows */
export type SearchView = {
  id: string;
  slug: string;
  name: string;
  shortName?: string | null;
  brand: Pick<ProductViewBrand, 'id' | 'name' | 'slug'> | null;
  category: Pick<ProductViewCategory, 'id' | 'name' | 'slug'>;
  thumbnailUrl: string | null;
  /** Card renditions of the thumbnail; null/absent when the DAM has none (use thumbnailUrl). */
  thumbnail?: CardThumbnail | null;
  pricing: Pick<ProductViewPricing, 'sellingPrice' | 'mrp' | 'compareAtPrice' | 'currency' | 'discountPercent'>;
  inStock: boolean;
  flags: ProductView['general']['flags'];
  averageRating: number | null;
  reviewCount: number;
  ageMin: number | null;
  ageMax: number | null;
  searchableText?: string;
  boost?: number;
  updatedAt?: string | null;
  /** Manufacturer part number of the default (or first) variant, if set. */
  mpn?: string | null;
  /** Default (or first) variant's barcode. Free-form — not guaranteed to be a valid GTIN. */
  barcode?: string | null;
};

/** Card / rail / wishlist */
export type CardView = Pick<SearchView, 'id' | 'slug' | 'name' | 'brand' | 'thumbnailUrl' | 'thumbnail' | 'pricing' | 'inStock' | 'flags' | 'averageRating' | 'reviewCount'>;

/** Cart / checkout line */
export type CheckoutView = {
  id: string;
  slug: string;
  name: string;
  categoryId?: string | null;
  brandId?: string | null;
  variantId: string;
  sku: string;
  thumbnailUrl: string | null;
  /** Card renditions of the thumbnail; null/absent when the DAM has none (use thumbnailUrl). */
  thumbnail?: CardThumbnail | null;
  pricing: Pick<ProductViewPricing, 'sellingPrice' | 'mrp' | 'compareAtPrice' | 'currency' | 'gstRate' | 'hsnCode'>;
  inventory: Pick<ProductViewInventory, 'inStock' | 'quantity' | 'minOrderQty' | 'maxOrderQty'>;
  weightGrams: number | null;
  attributes: Record<string, string>;
};

/** @deprecated use SearchView — kept for back-compat aliases */
export type ProductListView = SearchView;

export interface ProductPreviewResponse {
  viewport: 'desktop' | 'mobile';
  product: PDPView;
  health: ProductIntelligence | null;
  conversionReadiness: ConversionReadiness;
  completenessPercent: number;
}

export function toPDPView(v: ProductView): PDPView {
  const { costPrice: _c, ...publicPricing } = v.pricing;
  return {
    id: v.id,
    slug: v.slug,
    status: v.status,
    general: v.general,
    pricing: publicPricing,
    media: v.media,
    variants: v.variants.map((vr) => {
      const { costPrice: _vc, ...vp } = vr.pricing;
      return { ...vr, pricing: vp };
    }),
    attributes: v.attributes,
    specifications: v.specifications,
    content: v.content,
    seo: v.seo,
    compliance: v.compliance,
    gifting: v.gifting,
    trust: v.trust,
    reviews: v.reviews,
    recommendations: v.recommendations,
    conversionReadiness: v.conversionReadiness,
    updatedAt: v.updatedAt,
  };
}

export function toSearchView(v: ProductView): SearchView {
  const thumb = v.media.find((m) => m.role === 'thumbnail') ?? v.media[0];
  return {
    id: v.id,
    slug: v.slug,
    name: v.general.name,
    shortName: v.general.shortName,
    brand: v.general.brand ? { id: v.general.brand.id, name: v.general.brand.name, slug: v.general.brand.slug } : null,
    category: { id: v.general.category.id, name: v.general.category.name, slug: v.general.category.slug },
    thumbnailUrl: thumb?.url ?? null,
    pricing: {
      sellingPrice: v.pricing.sellingPrice,
      mrp: v.pricing.mrp,
      compareAtPrice: v.pricing.compareAtPrice,
      currency: v.pricing.currency,
      discountPercent: v.pricing.discountPercent,
    },
    inStock: v.variants.some((x) => x.inventory.inStock),
    flags: v.general.flags,
    averageRating: v.reviews.summary.averageRating || null,
    reviewCount: v.reviews.summary.reviewCount,
    ageMin: v.general.ageMin,
    ageMax: v.general.ageMax,
    boost: v.searchMeta?.boost ?? 0,
  };
}

export function toCardView(v: ProductView): CardView {
  const s = toSearchView(v);
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    brand: s.brand,
    thumbnailUrl: s.thumbnailUrl,
    pricing: s.pricing,
    inStock: s.inStock,
    flags: s.flags,
    averageRating: s.averageRating,
    reviewCount: s.reviewCount,
  };
}

export function toCheckoutView(
  v: ProductView,
  variantId: string,
): CheckoutView {
  const variant = v.variants.find((x) => x.id === variantId) ?? v.variants.find((x) => x.isDefault) ?? v.variants[0];
  if (!variant) {
    throw new Error(`toCheckoutView: no variant for product ${v.id}`);
  }
  const { costPrice: _c, ...pricing } = variant.pricing;
  const thumbUrl =
    resolveVariantThumbnailUrl(v.media, variant.id) ??
    v.media.find((m) => m.role === 'thumbnail')?.url ??
    v.media.find((m) => !m.variantId)?.url ??
    v.media[0]?.url ??
    null;
  return {
    id: v.id,
    slug: v.slug,
    name: v.general.name,
    categoryId: v.general.category?.id ?? null,
    brandId: v.general.brand?.id ?? null,
    variantId: variant.id,
    sku: variant.sku,
    thumbnailUrl: thumbUrl,
    pricing: {
      sellingPrice: pricing.sellingPrice,
      mrp: pricing.mrp,
      compareAtPrice: pricing.compareAtPrice,
      currency: pricing.currency,
      gstRate: pricing.gstRate,
      hsnCode: pricing.hsnCode,
    },
    inventory: {
      inStock: variant.inventory.inStock,
      quantity: variant.inventory.quantity,
      minOrderQty: variant.inventory.minOrderQty,
      maxOrderQty: variant.inventory.maxOrderQty,
    },
    weightGrams: variant.weightGrams,
    attributes: variant.attributes,
  };
}

/** Derive legacy PdpContent section blob from ProductView content[] — UI section props only */
export function contentSectionsToPdpContent(
  content: ProductView['content'],
): {
  perfectFor?: string[];
  developmentBenefits?: Array<{ title: string; description: string; icon?: string }>;
  sizeComparison?: { label: string; description: string; imageUrl?: string };
  boxContents?: Array<{ name: string; quantity?: number; imageUrl?: string }>;
  parentHighlights?: string[];
  highlights?: Array<{ title: string; description: string; icon?: string }>;
  faqs?: Array<{ question: string; answer: string }>;
  care?: string[];
  careInstructions?: string[];
} {
  const out: ReturnType<typeof contentSectionsToPdpContent> = {};
  for (const row of content ?? []) {
    const items = row.items;
    switch (row.section) {
      case 'perfect_for':
        out.perfectFor = asStringList(items);
        break;
      case 'learning_benefits':
      case 'development_benefits':
        out.developmentBenefits = asHighlights(items);
        break;
      case 'why_parents_love':
      case 'parent_highlights':
        out.parentHighlights = asStringList(items);
        break;
      case 'key_features':
      case 'highlights':
        out.highlights = asHighlights(items);
        break;
      case 'whats_included':
      case 'box_contents':
        out.boxContents = asBox(items);
        break;
      case 'faqs':
        out.faqs = asFaqs(items);
        break;
      case 'care':
      case 'care_instructions':
        out.careInstructions = asStringList(items);
        break;
      case 'size_comparison':
        if (items && typeof items === 'object' && !Array.isArray(items)) {
          out.sizeComparison = items as { label: string; description: string; imageUrl?: string };
        }
        break;
      default:
        break;
    }
  }
  return out;
}

/** Public storefront PDP envelope — product is PDPView only; companions are not product payloads */
export interface StorefrontPdpResponse {
  product: PDPView;
  offers: {
    freeShippingThreshold: number | null;
    coupons: Array<{ code: string; description: string; discountType: string; discountValue: string }>;
  };
  recentlyViewed: CardView[];
}

function asStringList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items.map((x) => (typeof x === 'string' ? x : String((x as { text?: string })?.text ?? ''))).filter(Boolean);
}

function asHighlights(items: unknown): Array<{ title: string; description: string; icon?: string }> {
  if (!Array.isArray(items)) return [];
  return items.map((x) => {
    if (typeof x === 'string') return { title: x, description: '' };
    const o = x as { title?: string; description?: string; icon?: string; text?: string };
    return { title: o.title ?? o.text ?? '', description: o.description ?? '', icon: o.icon };
  });
}

function asBox(items: unknown): Array<{ name: string; quantity?: number; imageUrl?: string }> {
  if (!Array.isArray(items)) return [];
  return items.map((x) => {
    if (typeof x === 'string') return { name: x };
    const o = x as { name?: string; quantity?: number; imageUrl?: string; text?: string };
    return { name: o.name ?? o.text ?? '', quantity: o.quantity, imageUrl: o.imageUrl };
  });
}

function asFaqs(items: unknown): Array<{ question: string; answer: string }> {
  if (!Array.isArray(items)) return [];
  return repairFaqs(
    items.map((x) => {
      const o = x as { question?: string; answer?: string; q?: string; a?: string };
      return { question: o.question ?? o.q ?? '', answer: o.answer ?? o.a ?? '' };
    }),
  );
}

const FAQ_QUESTION_PREFIX = /^\s*(?:q(?:uestion)?\s*\d*\s*[:.)-]\s*)/i;
const FAQ_ANSWER_PREFIX = /^\s*(?:a(?:ns(?:wer)?)?\s*\d*\s*[:.)-]\s*)/i;

/**
 * Some stored FAQs were saved with the answer as a separate entry that has an
 * empty `answer` ("Q1. …?" followed by "Answer: …" / a plain statement). Pair
 * those back up using only the stored text, strip the Q/A labels, and drop any
 * entry that still has no answer so FAQPage markup and the accordion never show
 * a question with an empty answer. Nothing is invented.
 */
export function repairFaqs(
  faqs: Array<{ question: string; answer: string }>,
): Array<{ question: string; answer: string }> {
  const out: Array<{ question: string; answer: string }> = [];
  for (let i = 0; i < faqs.length; i += 1) {
    const cur = faqs[i]!;
    const question = cur.question.replace(FAQ_QUESTION_PREFIX, '').trim();
    let answer = cur.answer.trim();
    if (!answer) {
      const next = faqs[i + 1];
      const nextText = next && !next.answer.trim() ? next.question.trim() : '';
      const nextIsQuestion = FAQ_QUESTION_PREFIX.test(nextText) || nextText.endsWith('?');
      if (question.endsWith('?') && nextText && !nextIsQuestion) {
        answer = nextText.replace(FAQ_ANSWER_PREFIX, '').trim();
        i += 1;
      }
    }
    if (question && answer) out.push({ question, answer });
  }
  return out;
}
