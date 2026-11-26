/**
 * Phase 2 — projection → UI prop adapters.
 * Prefer CardView / SearchView pass-through; thin picks only when needed.
 */
import type { CardThumbnail, CardView, PDPView, ProductViewVariant, SearchView } from '@repo/types';
import { contentSectionsToPdpContent } from '@repo/types';
import type { ProductCardProduct } from '@/components/products/card/types';

/**
 * The stored 320px / 640px card renditions, when the payload carries them.
 * Dropping this field makes every card load the original upload (often
 * 2000-4000px, ~400 KB) for a ~185px tile — measured live on 24 Nov 2026 at
 * 4.9 MB of images for one mobile search page.
 */
export function coerceCardThumbnail(raw: unknown): CardThumbnail | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  const small = typeof t.small === 'string' && t.small.trim() ? t.small : undefined;
  const medium = typeof t.medium === 'string' && t.medium.trim() ? t.medium : undefined;
  if (!small && !medium) return null;
  return {
    ...(small ? { small } : {}),
    ...(medium ? { medium } : {}),
    // Cards never paint the blurhash (the frame background does), and it is
    // ~250 bytes of base64 per card serialised into both the HTML and the RSC
    // payload: ~24 KB on the homepage. Dropped here; the PDP keeps its own.
    blurHash: null,
  };
}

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
    thumbnail: coerceCardThumbnail(p.thumbnail),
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
    thumbnail: coerceCardThumbnail(v.thumbnail),
    pricing: v.pricing,
    inStock: v.inStock,
    flags: v.flags,
    averageRating: v.averageRating,
    reviewCount: v.reviewCount,
  };
}

/**
 * One adapted object per source object. A grid adapts its products on every
 * render; without this each render handed every card a brand-new `product`
 * prop, so appending a batch of 40 re-rendered every card already on the
 * page (measured: 1.2 s tap delay with 120 products loaded). With it, a
 * memoised card sees the same object and is skipped.
 * Weak: the entry goes when the product object does.
 */
const ADAPTED = new WeakMap<object, ProductCardProduct>();

/** SearchView or CardView → ProductCard with optional badge derivation */
export function toProductCardProduct(v: SearchView | CardView): ProductCardProduct {
  const known = ADAPTED.get(v);
  if (known) return known;
  const adapted = adaptProductCard(v);
  ADAPTED.set(v, adapted);
  return adapted;
}

function adaptProductCard(v: SearchView | CardView): ProductCardProduct {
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

/**
 * Turns an upload filename into a readable hint: "1788439744714-wooden_jigsaw_puzzle.webp"
 * → "wooden jigsaw puzzle". Returns '' when nothing descriptive survives.
 */
export function describeImageFilename(url: string): string {
  const file = url.split('?')[0]?.split('/').pop() ?? '';
  const stem = file.replace(/\.[a-z0-9]+$/i, '');
  const words = stem
    .replace(/^\d{6,}[-_]?/, '') // upload timestamp prefix
    .replace(/[-_]+/g, ' ')
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  // Reject filenames that are just ids/hashes.
  return /[a-z]{3,}/.test(words) && words.length >= 6 ? words : '';
}

/**
 * Alt text for a product image, in priority order: the DAM/PIM alt the
 * merchandiser wrote → the product name for the primary image → the product
 * name plus what the upload filename says the shot is (e.g. "Kids Puzzle Toy
 * Set – wooden jigsaw puzzle") → the product name plus a view index.
 * Confirmed live: every gallery image carried a null alt, so all four images
 * of a product fell back to the identical product name.
 */
export function productImageAlt(
  productName: string,
  index: number,
  url: string,
  explicitAlt?: string | null,
): string {
  const explicit = explicitAlt?.trim();
  if (explicit) return explicit;
  const name = productName.trim();
  if (index === 0) return name;
  const hint = describeImageFilename(url);
  if (hint && !name.toLowerCase().includes(hint)) return `${name} – ${hint}`;
  return `${name} – view ${index + 1}`;
}

export function pdpMediaImages(product: PDPView) {
  return (product.media ?? [])
    .filter((m) => m.role !== 'video' && m.url)
    .map((m, i) => ({
      id: m.id,
      assetId: m.assetId ?? null,
      url: m.url!,
      alt: productImageAlt(product.general.name, i, m.url!, (m as { alt?: string | null }).alt),
      sortOrder: m.sortOrder ?? i,
      blurHash: null as string | null,
      width: typeof m.width === 'number' && m.width > 0 ? m.width : null,
      height: typeof m.height === 'number' && m.height > 0 ? m.height : null,
      variantId: m.variantId ?? null,
      // Renditions stored at upload: the gallery serves these instead of the original.
      variants: m.variants ?? null,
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
