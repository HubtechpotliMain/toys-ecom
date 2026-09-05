/**
 * Shared product media resolution — single source of truth for PDP, PLP, cards, cart, wishlist.
 * Prefer product_media + media_assets; fall back to legacy product_images.
 */

import type { ImageVariantMap } from '@repo/types';

export interface ResolvedMediaItem {
  id: string;
  productId: string;
  assetId: string;
  role: string;
  variantId: string | null;
  sortOrder: number;
  url: string;
  alt: string | null;
  /**
   * DAM-generated renditions keyed by variant type (`thumbnail` 150px, `small`
   * 320px, `medium` 640px, `large` 1280px, plus `webp`/`avif` at 1280px).
   * Empty for legacy `product_images` rows, which only ever had one URL —
   * consumers must fall back to `url`.
   */
  variants: ImageVariantMap;
  width: number | null;
  height: number | null;
  blurHash: string | null;
}

export interface ResolvedProductMedia {
  thumbnail: string | null;
  primary: string | null;
  gallery: string[];
  lifestyle: string[];
  hasVideo: boolean;
  /** Renditions of the image `thumbnail` points at — for cards and cart lines. */
  thumbnailVariants: ImageVariantMap;
  thumbnailBlurHash: string | null;
  /** Full ordered items for PDP / gallery (includes video URLs when present). */
  items: ResolvedMediaItem[];
}

const EMPTY: ResolvedProductMedia = {
  thumbnail: null,
  primary: null,
  gallery: [],
  lifestyle: [],
  hasVideo: false,
  thumbnailVariants: {},
  thumbnailBlurHash: null,
  items: [],
};

const VIDEO_ROLES = new Set(['video']);
const NON_IMAGE_ROLES = new Set(['video', 'manual_pdf', 'certificate']);

function isImageRole(role: string): boolean {
  return !NON_IMAGE_ROLES.has(role);
}

function pickByRole(items: ResolvedMediaItem[], role: string): ResolvedMediaItem | null {
  return items.find((i) => i.role === role && i.url) ?? null;
}

function firstImage(items: ResolvedMediaItem[]): ResolvedMediaItem | null {
  return items.find((i) => isImageRole(i.role) && i.url) ?? null;
}

/** Pure assembly from already-fetched rows (testable without DB). */
export function assembleResolvedMedia(
  productId: string,
  pimItems: ResolvedMediaItem[],
  legacyUrls: Array<{
    url: string;
    alt?: string | null;
    sortOrder?: number;
    id?: string;
    variantId?: string | null;
    width?: number | null;
    height?: number | null;
    blurHash?: string | null;
  }>,
): ResolvedProductMedia {
  let items = [...pimItems].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  if (items.length === 0 && legacyUrls.length > 0) {
    const sorted = [...legacyUrls].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    items = sorted.map((img, i) => ({
      id: img.id ?? `${productId}-legacy-${i}`,
      productId,
      assetId: img.id ?? `${productId}-legacy-${i}`,
      role: i === 0 ? 'thumbnail' : 'gallery',
      variantId: img.variantId ?? null,
      sortOrder: img.sortOrder ?? i,
      url: img.url,
      alt: img.alt ?? null,
      variants: {},
      width: img.width ?? null,
      height: img.height ?? null,
      blurHash: img.blurHash ?? null,
    }));
  }

  if (items.length === 0) {
    return emptyResolvedMedia();
  }

  const thumbnailItem =
    pickByRole(items, 'thumbnail') ?? pickByRole(items, 'primary') ?? firstImage(items);
  const thumbnail = thumbnailItem?.url ?? null;

  const primary = pickByRole(items, 'primary')?.url ?? thumbnail;

  const gallery = items
    .filter((i) => (i.role === 'gallery' || i.role === 'hover' || i.role === '360') && i.url)
    .map((i) => i.url);

  // Ensure gallery has something useful for carousels when only thumbnail/primary exist
  if (gallery.length === 0) {
    const fallbacks = items.filter((i) => isImageRole(i.role) && i.url).map((i) => i.url);
    for (const u of fallbacks) {
      if (!gallery.includes(u)) gallery.push(u);
    }
  }

  const lifestyle = items.filter((i) => i.role === 'lifestyle' && i.url).map((i) => i.url);
  const hasVideo = items.some((i) => VIDEO_ROLES.has(i.role) && i.url);

  return {
    thumbnail,
    primary,
    gallery,
    lifestyle,
    hasVideo,
    thumbnailVariants: thumbnailItem?.variants ?? {},
    thumbnailBlurHash: thumbnailItem?.blurHash ?? null,
    items,
  };
}

export function emptyResolvedMedia(): ResolvedProductMedia {
  return { ...EMPTY, gallery: [], lifestyle: [], items: [], thumbnailVariants: {} };
}

/**
 * Card-sized renditions for list surfaces. `null` when the DAM has produced
 * nothing for this image (legacy rows), so the client falls back to `url`.
 */
export function cardThumbnail(
  variants: ImageVariantMap,
  blurHash: string | null,
): { small?: string; medium?: string; blurHash: string | null } | null {
  if (!variants.small && !variants.medium && !blurHash) return null;
  return {
    ...(variants.small ? { small: variants.small } : {}),
    ...(variants.medium ? { medium: variants.medium } : {}),
    blurHash,
  };
}
