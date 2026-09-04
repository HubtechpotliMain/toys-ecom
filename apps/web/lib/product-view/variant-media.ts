import type { ProductImageDetail } from '@repo/types';
import { resolveMediaForVariant, type VariantResolvableMedia } from '@repo/types';

export type { VariantResolvableMedia };

/**
 * Media for a SINGLE variant — the variant's own shots followed by shared
 * product-level media.
 *
 * Use this where one variant is the whole subject: a cart line thumbnail, a
 * wishlist card, an OG image. Do NOT use it to build the PDP gallery: the PDP
 * shows the complete product, and filtering there is what used to make the
 * other colours' photos disappear the moment a shopper picked a swatch.
 */
export function resolvePdpGalleryImages(
  images: ProductImageDetail[],
  variantId: string | null | undefined,
): ProductImageDetail[] {
  if (!variantId) return images;
  return resolveMediaForVariant(images as VariantResolvableMedia[], variantId) as ProductImageDetail[];
}

/**
 * The image the hero should jump to when a variant is selected.
 *
 * Only a shot the variant actually owns counts. Shared media (packaging, size
 * chart) is not "this variant's photo", so when a variant carries none of its
 * own images this returns null and the caller leaves the hero where it is —
 * a silent no-op beats snapping the shopper to an unrelated slide.
 */
export function variantPrimaryImageId(
  images: ProductImageDetail[],
  variantId: string | null | undefined,
): string | null {
  if (!variantId) return null;
  const owned = images.filter((img) => img.variantId === variantId);
  if (!owned.length) return null;
  const sorted = [...owned].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id.localeCompare(b.id),
  );
  return sorted[0]!.id;
}

export { resolveMediaForVariant, resolveVariantThumbnailUrl } from '@repo/types';
