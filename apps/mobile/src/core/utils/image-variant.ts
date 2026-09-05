import { PixelRatio } from 'react-native';
import type { CardThumbnail, ImageVariantMap } from '@repo/types';
import { IMAGE_VARIANT_WIDTHS } from '@repo/types';

export interface PickedImage {
  uri: string;
  /** Intrinsic width of the chosen rendition when known. */
  width?: number;
  blurHash?: string | null;
}

/** Device pixel ratio, capped at 3 — nothing above that is visible on a phone. */
export function effectivePixelRatio(): number {
  const ratio = PixelRatio.get();
  return Math.min(Math.max(ratio, 1), 3);
}

/**
 * Smallest DAM rendition whose width covers the rendered box at the device's
 * pixel density; otherwise the largest available; otherwise the original.
 * Modern formats are only considered for large targets (their width is 1280).
 */
export function pickImageVariant(
  variants: ImageVariantMap | undefined | null,
  originalUrl: string | null | undefined,
  renderedWidthDp: number,
  opts: { preferModern?: boolean } = {},
): PickedImage | null {
  const targetPx = Math.ceil(renderedWidthDp * effectivePixelRatio());
  const sized: { key: 'thumbnail' | 'small' | 'medium' | 'large'; width: number; uri: string }[] = [];
  for (const key of ['thumbnail', 'small', 'medium', 'large'] as const) {
    const uri = variants?.[key];
    if (uri) sized.push({ key, width: IMAGE_VARIANT_WIDTHS[key], uri });
  }
  sized.sort((a, b) => a.width - b.width);

  const fit = sized.find((v) => v.width >= targetPx);
  if (fit) {
    if (opts.preferModern && fit.key === 'large') {
      const modern = variants?.avif ?? variants?.webp;
      if (modern) return { uri: modern, width: 1280 };
    }
    return { uri: fit.uri, width: fit.width };
  }
  const largest = sized[sized.length - 1];
  if (largest) {
    if (opts.preferModern && (variants?.avif || variants?.webp)) return { uri: (variants.avif ?? variants.webp) as string, width: 1280 };
    return { uri: largest.uri, width: largest.width };
  }
  if (originalUrl) return { uri: originalUrl };
  return null;
}

/** Card surfaces: use the compact `thumbnail` object from SearchView/CheckoutView. */
export function pickCardImage(thumbnail: CardThumbnail | null | undefined, thumbnailUrl: string | null | undefined, renderedWidthDp: number): PickedImage | null {
  const picked = pickImageVariant(
    { small: thumbnail?.small, medium: thumbnail?.medium },
    thumbnailUrl,
    renderedWidthDp,
  );
  if (!picked) return null;
  return { ...picked, blurHash: thumbnail?.blurHash ?? null };
}

/** Dev-only guard used by AppImage: warn when a card requests a large rendition. */
export function isOversized(picked: PickedImage | null, renderedWidthDp: number): boolean {
  if (!picked?.width) return false;
  return picked.width > renderedWidthDp * effectivePixelRatio() * 2.2;
}
