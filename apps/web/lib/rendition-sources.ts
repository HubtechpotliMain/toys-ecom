import { IMAGE_VARIANT_WIDTHS, type ImageVariantMap } from '@repo/types';
import type { CardImageSources } from './card-image';
import { mediaUrl } from './media-url';

/**
 * Sources for a gallery / detail image from the renditions stored at upload
 * (`thumbnail` 150px, `small` 320px, `medium` 640px JPEG; `webp` and `large`
 * up to 1280px). Renditions are never upscaled, so a small original keeps its
 * own width — pass `originalWidth` so the srcset descriptors stay truthful.
 *
 * The storefront serves images unoptimised (`images.unoptimized` in
 * next.config.ts — the Cloudflare Images allowance ran out on 24 Nov 2026),
 * so without this every gallery slide and every 80px thumbnail downloaded the
 * original upload, often 2000-4000px and several hundred KB.
 *
 * The top rung is the `webp` rendition: measured on live products it is ~35%
 * smaller than the 1280px `large` JPEG and smaller than the original upload.
 *
 * `chain` always ends with the original, so a missing or broken rendition
 * degrades to the original instead of a broken image.
 */
const isPng = (url: string | null) => Boolean(url && /.png(?:[?#]|$)/i.test(url));

export function renditionSources(
  originalUrl: string | null | undefined,
  variants: ImageVariantMap | null | undefined,
  use: 'detail' | 'thumb' = 'detail',
  originalWidth?: number | null,
): CardImageSources | null {
  const original = typeof originalUrl === 'string' && originalUrl.trim() ? mediaUrl(originalUrl) : null;
  const v = variants ?? {};
  const pick = (k: keyof ImageVariantMap) => {
    const url = v[k];
    return typeof url === 'string' && url.trim() ? mediaUrl(url) : null;
  };
  const cap = (w: number) =>
    originalWidth && Number.isFinite(originalWidth) && originalWidth > 0 ? Math.min(w, originalWidth) : w;

  const ladder: Array<[string, number]> = [];
  const add = (url: string | null, width: number) => {
    const w = cap(width);
    // Equal widths add nothing to srcset (a tiny original has one file per rendition).
    if (url && !ladder.some(([u, lw]) => u === url || lw === w)) ladder.push([url, w]);
  };
  if (use === 'thumb') {
    add(pick('thumbnail'), IMAGE_VARIANT_WIDTHS.thumbnail);
    add(pick('small'), IMAGE_VARIANT_WIDTHS.small);
  } else if (isPng(pick('small') ?? pick('medium')) && pick('webp')) {
    // PNG uploads get PNG small/medium renditions (to keep transparency), and
    // a 640px RGBA PNG is usually larger than the 1280px webp rendition,
    // which keeps the alpha channel too. Offer only the webp.
    add(pick('webp'), IMAGE_VARIANT_WIDTHS.webp);
  } else {
    add(pick('small'), IMAGE_VARIANT_WIDTHS.small);
    add(pick('medium'), IMAGE_VARIANT_WIDTHS.medium);
    add(pick('webp') ?? pick('large'), IMAGE_VARIANT_WIDTHS.webp);
  }

  // Fallback order: the best rendition first, then the others, then the original.
  const best = use === 'thumb' ? ladder[0]?.[0] : ladder[ladder.length - 1]?.[0];
  const chain = [best, ...ladder.map(([u]) => u).reverse(), original].filter(
    (u, i, all): u is string => typeof u === 'string' && all.indexOf(u) === i,
  );
  if (chain.length === 0) return null;

  return {
    src: chain[0]!,
    srcSet: ladder.length > 1 ? ladder.map(([u, w]) => `${u} ${w}w`).join(', ') : undefined,
    chain,
  };
}
