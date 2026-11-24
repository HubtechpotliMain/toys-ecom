import type { CardThumbnail } from '@repo/types';
import { mediaUrl } from './media-url';

/**
 * Widths of the renditions the API stores for every uploaded image
 * (`MEDIA_VARIANT_WIDTHS` in the media module). They are generated once, at
 * upload, and served as plain files: no request ever triggers a resize.
 */
export const CARD_RENDITION_WIDTHS = { small: 320, medium: 640 } as const;

export interface CardImageSources {
  /** What a browser without `srcset` support loads. */
  src: string;
  /** Stored renditions, smallest first. Absent when the image has none. */
  srcSet?: string;
  /**
   * Every URL worth trying, best first, ending with the original upload. If a
   * rendition is missing or fails, the next one is used, so a missing variant
   * can never leave a broken image.
   */
  chain: string[];
}

function usable(url: string | null | undefined): url is string {
  return typeof url === 'string' && url.trim().length > 0;
}

/**
 * Choose what a product card should load.
 *
 * A card is at most ~350 CSS px wide, so the 640px rendition covers a 2x
 * desktop and a 3x phone. The original (often 1000px+, several hundred KB) is
 * therefore never offered to the browser as a first choice; it is only the
 * last resort when the renditions are unavailable.
 */
export function cardImageSources(
  originalUrl: string | null | undefined,
  thumbnail: CardThumbnail | null | undefined,
): CardImageSources | null {
  const small = usable(thumbnail?.small) ? mediaUrl(thumbnail!.small!) : null;
  const medium = usable(thumbnail?.medium) ? mediaUrl(thumbnail!.medium!) : null;
  const original = usable(originalUrl) ? mediaUrl(originalUrl) : null;

  const chain = [medium, small, original].filter(usable);
  // The same URL can appear twice (an image narrower than 320px keeps one
  // file for every rendition); trying it again after it failed is pointless.
  const unique = chain.filter((url, index) => chain.indexOf(url) === index);
  if (unique.length === 0) return null;

  const candidates: string[] = [];
  if (small) candidates.push(`${small} ${CARD_RENDITION_WIDTHS.small}w`);
  if (medium && medium !== small) candidates.push(`${medium} ${CARD_RENDITION_WIDTHS.medium}w`);

  return {
    src: unique[0]!,
    // A single candidate adds nothing over `src`.
    srcSet: candidates.length > 1 ? candidates.join(', ') : undefined,
    chain: unique,
  };
}
