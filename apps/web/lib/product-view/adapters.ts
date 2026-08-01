/**
 * Phase 2 — projection → UI prop adapters.
 * Prefer CardView / SearchView pass-through; thin picks only when needed.
 */
import type { CardView, PDPView, ProductViewVariant, SearchView } from '@repo/types';
import { contentSectionsToPdpContent } from '@repo/types';
import type { ProductCardProduct } from '@/components/products/card/types';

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
  const card = 'category' in v ? searchViewToCardView(v) : v;
  return {
    ...card,
    badge: card.flags.newArrival
      ? 'new_arrival'
      : card.flags.bestSeller
        ? 'bestseller'
        : null,
  };
}

export function pdpMediaImages(product: PDPView) {
  return product.media
    .filter((m) => m.role !== 'video' && m.url)
    .map((m, i) => ({
      id: m.id,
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
  return product.media
    .filter((m) => m.role === 'video' && m.url)
    .map((m, i) => ({
      id: m.id,
      url: m.url!,
      thumbnailUrl: null as string | null,
      title: null as string | null,
      sortOrder: m.sortOrder ?? i,
    }));
}

export function pdpContentSections(product: PDPView) {
  return contentSectionsToPdpContent(product.content);
}

export function pdpDefaultVariant(product: PDPView): ProductViewVariant | undefined {
  return product.variants.find((v) => v.isDefault) ?? product.variants[0];
}

const TRUST_DESCRIPTIONS: Record<string, string> = {
  bis: 'BIS certified toy',
  genuine: 'Authentic brand product',
  easy_returns: 'Easy returns',
  secure_payment: 'Secure checkout',
  fast_delivery: 'Fast delivery across India',
};

export function pdpTrustBullets(product: PDPView) {
  return product.trust.map((t) => ({
    icon: t.icon ?? 'shield',
    title: t.label,
    description: TRUST_DESCRIPTIONS[t.code] ?? '',
  }));
}
