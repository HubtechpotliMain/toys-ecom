import type { ProductImageDetail } from '@repo/types';
import { resolveMediaForVariant, type VariantResolvableMedia } from '@repo/types';

export type { VariantResolvableMedia };

/** Map PDP gallery images for exact variant resolution. */
export function resolvePdpGalleryImages(
  images: ProductImageDetail[],
  variantId: string | null | undefined,
): ProductImageDetail[] {
  if (!variantId) return images;
  return resolveMediaForVariant(images as VariantResolvableMedia[], variantId) as ProductImageDetail[];
}

export { resolveMediaForVariant, resolveVariantThumbnailUrl } from '@repo/types';
