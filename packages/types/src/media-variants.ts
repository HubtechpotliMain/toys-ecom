/**
 * DAM image renditions surfaced to storefront clients.
 *
 * Keys mirror `media_variants.variant_type` as produced by the API's
 * MediaProcessingService: `thumbnail` (150px), `small` (320px), `medium`
 * (640px), `large` (1280px) in the source format, plus `webp` and `avif`
 * re-encodes at 1280px. Every key is optional: legacy assets that predate the
 * DAM have no renditions at all, and a still-processing upload has some.
 */
export const IMAGE_VARIANT_TYPES = ['thumbnail', 'small', 'medium', 'large', 'webp', 'avif'] as const;
export type ImageVariantType = (typeof IMAGE_VARIANT_TYPES)[number];

/** Rendition URLs keyed by variant type. */
export type ImageVariantMap = Partial<Record<ImageVariantType, string>>;

/** Pixel width each sized rendition is constrained to. */
export const IMAGE_VARIANT_WIDTHS: Record<ImageVariantType, number> = {
  thumbnail: 150,
  small: 320,
  medium: 640,
  large: 1280,
  webp: 1280,
  avif: 1280,
};

/**
 * Card-sized renditions for list surfaces (PLP, rails, wishlist, cart lines).
 * `null` on `SearchView.thumbnail` means "no renditions — use `thumbnailUrl`".
 */
export interface CardThumbnail {
  small?: string;
  medium?: string;
  blurHash: string | null;
}
