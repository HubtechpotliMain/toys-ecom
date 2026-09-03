/**
 * Phase 2 — projection → UI prop adapters.
 * Prefer CardView / SearchView pass-through; thin picks only when needed.
 */
import type { CardView, PDPView, ProductViewVariant, SearchView } from '@repo/types';
import { contentSectionsToPdpContent } from '@repo/types';
import type { ProductCardProduct } from '@/components/products/card/types';

/**
 * Normalize CardView or legacy flat product payloads (basePrice / compareAtPrice)
 * so homepage SSG never crashes when API and web deploy versions diverge.
 */
export function coerceCardView(raw: unknown): CardView | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.id !== 'string' || typeof p.slug !== 'string' || typeof p.name !== 'string') {
    return null;
  }

  const pricingRaw =
    p.pricing && typeof p.pricing === 'object' ? (p.pricing as Record<string, unknown>) : null;

  const sellingPrice =
    (pricingRaw?.sellingPrice != null ? String(pricingRaw.sellingPrice) : null) ??
    (p.basePrice != null ? String(p.basePrice) : null) ??
    (p.price != null ? String(p.price) : null) ??
    '0';

  const compareAtPrice =
    pricingRaw?.compareAtPrice != null
      ? String(pricingRaw.compareAtPrice)
      : p.compareAtPrice != null
        ? String(p.compareAtPrice)
        : null;

  const mrp =
    pricingRaw?.mrp != null ? String(pricingRaw.mrp) : compareAtPrice;

  const flagsRaw =
    p.flags && typeof p.flags === 'object' ? (p.flags as Record<string, unknown>) : null;

  const brandRaw = p.brand && typeof p.brand === 'object' ? (p.brand as Record<string, unknown>) : null;

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand:
      brandRaw && typeof brandRaw.id === 'string' && typeof brandRaw.name === 'string'
        ? {
            id: brandRaw.id,
            name: brandRaw.name,
            slug: typeof brandRaw.slug === 'string' ? brandRaw.slug : brandRaw.id,
          }
        : null,
    thumbnailUrl:
      (typeof p.thumbnailUrl === 'string' ? p.thumbnailUrl : null) ??
      (typeof p.imageUrl === 'string' ? p.imageUrl : null) ??
      null,
    pricing: {
      sellingPrice,
      mrp,
      compareAtPrice,
      currency: 'INR',
      discountPercent:
        pricingRaw?.discountPercent != null && Number.isFinite(Number(pricingRaw.discountPercent))
          ? Number(pricingRaw.discountPercent)
          : null,
    },
    inStock: typeof p.inStock === 'boolean' ? p.inStock : true,
    flags: {
      featured: Boolean(flagsRaw?.featured ?? p.isFeatured),
      newArrival: Boolean(flagsRaw?.newArrival ?? p.isNewArrival),
      bestSeller: Boolean(flagsRaw?.bestSeller ?? p.isBestSeller),
      trending: Boolean(flagsRaw?.trending ?? p.isTrending),
      recommended: Boolean(flagsRaw?.recommended),
    },
    averageRating: p.averageRating != null && p.averageRating !== '' ? Number(p.averageRating) : null,
    reviewCount: typeof p.reviewCount === 'number' ? p.reviewCount : 0,
  };
}

export function coerceCardViews(raw: unknown): CardView[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(coerceCardView).filter((c): c is CardView => c != null);
}

export function searchViewToCardView(v: SearchView): CardView {
  return {
    id: v.id,
    slug: v.slug,
    name: v.name,
    brand: v.brand,
    thumbnailUrl: v.thumbnailUrl,
    pricing: v.pricing,
    inStock: v.inStock,
    flags: v.flags,
    averageRating: v.averageRating,
    reviewCount: v.reviewCount,
  };
}

/** SearchView or CardView → ProductCard with optional badge derivation */
export function toProductCardProduct(v: SearchView | CardView): ProductCardProduct {
  const coerced = coerceCardView(v);
  const card = coerced ?? ('category' in v ? searchViewToCardView(v) : v);
  const ageSource = 'ageMin' in v || 'ageMax' in v ? (v as SearchView) : null;
  return {
    ...card,
    badge: card.flags?.newArrival
      ? 'new_arrival'
      : card.flags?.bestSeller
        ? 'bestseller'
        : null,
    ageMin: ageSource?.ageMin ?? null,
    ageMax: ageSource?.ageMax ?? null,
  };
}

export function pdpMediaImages(product: PDPView) {
  return (product.media ?? [])
    .filter((m) => m.role !== 'video' && m.url)
    .map((m, i) => ({
      id: m.id,
      assetId: m.assetId ?? null,
      url: m.url!,
      alt: (m as { alt?: string | null }).alt ?? product.general.name,
      sortOrder: m.sortOrder ?? i,
      blurHash: null as string | null,
      width: null as number | null,
      height: null as number | null,
      variantId: m.variantId ?? null,
    }));
}

export function pdpMediaVideos(product: PDPView) {
  return (product.media ?? [])
    .filter((m) => m.role === 'video' && m.url)
    .map((m, i) => ({
      id: m.id,
      url: m.url!,
      thumbnailUrl: null as string | null,
      title: null as string | null,
      sortOrder: m.sortOrder ?? i,
      variantId: m.variantId ?? null,
    }));
}

export function pdpContentSections(product: PDPView) {
  return contentSectionsToPdpContent(product.content ?? []);
}

export function pdpDefaultVariant(product: PDPView): ProductViewVariant | undefined {
  return product.variants?.find((v) => v.isDefault) ?? product.variants?.[0];
}

const TRUST_DESCRIPTIONS: Record<string, string> = {
  bis: 'BIS certified toy',
  genuine: 'Authentic brand product',
  easy_returns: 'Easy returns',
  secure_payment: 'Secure checkout',
  fast_delivery: 'Fast delivery across India',
};

export function pdpTrustBullets(product: PDPView) {
  return (product.trust ?? []).map((t) => ({
    icon: t.icon ?? 'shield',
    title: t.label,
    description: TRUST_DESCRIPTIONS[t.code] ?? '',
  }));
}
