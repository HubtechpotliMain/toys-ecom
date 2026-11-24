import { describe, expect, it } from 'vitest';
import { renditionSources } from '../rendition-sources';
import { coerceCardThumbnail, coerceCardView, pdpMediaImages, toProductCardProduct } from '../product-view/adapters';
import { mediaOriginOf, mediaUrl } from '../media-url';

const HOST = 'https://pub-464047ea22fc4a1fa55c05f30301a867.r2.dev';
const ORIGINAL = `${HOST}/uploads/1795266017144-racing_gear_car.webp`;
const V = {
  thumbnail: `${HOST}/variants/a/thumbnail-1.jpeg`,
  small: `${HOST}/variants/a/small-1.jpeg`,
  medium: `${HOST}/variants/a/medium-1.jpeg`,
  large: `${HOST}/variants/a/large-1.jpeg`,
  webp: `${HOST}/variants/a/webp-1.webp`,
  avif: `${HOST}/variants/a/avif-1.avif`,
};

describe('renditionSources', () => {
  it('offers small/medium/webp for detail images, never the original first', () => {
    const s = renditionSources(ORIGINAL, V, 'detail')!;
    expect(s.srcSet).toBe(`${V.small} 320w, ${V.medium} 640w, ${V.webp} 1280w`);
    expect(s.src).toBe(V.webp);
    expect(s.chain).toEqual([V.webp, V.medium, V.small, ORIGINAL]);
  });

  it('uses the 150px thumbnail for the gallery rail', () => {
    const s = renditionSources(ORIGINAL, V, 'thumb')!;
    expect(s.src).toBe(V.thumbnail);
    expect(s.srcSet).toBe(`${V.thumbnail} 150w, ${V.small} 320w`);
    expect(s.chain.at(-1)).toBe(ORIGINAL);
  });

  it('caps descriptors at the original width and drops duplicate widths', () => {
    // A 300px original: small/medium/webp all stay 300px wide.
    const s = renditionSources(ORIGINAL, V, 'detail', 300)!;
    expect(s.srcSet).toBeUndefined();
    expect(s.chain[0]).toBe(V.small);
    expect(s.chain.at(-1)).toBe(ORIGINAL);
  });

  it('prefers the webp rendition for PNG uploads (keeps alpha, far smaller)', () => {
    const png = {
      small: `${HOST}/variants/b/small-1.png`,
      medium: `${HOST}/variants/b/medium-1.png`,
      webp: `${HOST}/variants/b/webp-1.webp`,
    };
    const s = renditionSources(`${HOST}/uploads/x.png`, png, 'detail')!;
    expect(s.src).toBe(png.webp);
    expect(s.chain).toEqual([png.webp, `${HOST}/uploads/x.png`]);
  });

  it('falls back to the original alone when there are no renditions', () => {
    expect(renditionSources(ORIGINAL, null)).toEqual({ src: ORIGINAL, srcSet: undefined, chain: [ORIGINAL] });
    expect(renditionSources('', {})).toBeNull();
  });
});

describe('card adapters keep the stored renditions', () => {
  const raw = {
    id: 'p1',
    slug: 'car',
    name: 'Car',
    thumbnailUrl: ORIGINAL,
    thumbnail: { small: V.small, medium: V.medium, blurHash: null },
    pricing: { sellingPrice: '493.00', mrp: '549.00', compareAtPrice: '549.00' },
  };

  it('coerceCardView passes thumbnail through (it used to drop it)', () => {
    expect(coerceCardView(raw)!.thumbnail).toEqual({ small: V.small, medium: V.medium, blurHash: null });
  });

  it('toProductCardProduct keeps thumbnail', () => {
    expect(toProductCardProduct(raw as never).thumbnail?.medium).toBe(V.medium);
  });

  it('rejects malformed thumbnails', () => {
    expect(coerceCardThumbnail({ small: '  ', medium: 3 })).toBeNull();
    expect(coerceCardThumbnail('x')).toBeNull();
    expect(coerceCardThumbnail({ medium: V.medium, blurHash: 'UklGR...' })).toEqual({ medium: V.medium, blurHash: null });
  });

  it('pdpMediaImages carries variants and real dimensions', () => {
    const imgs = pdpMediaImages({
      general: { name: 'Car' },
      media: [{ id: 'm', assetId: 'a', role: 'gallery', sortOrder: 0, url: ORIGINAL, variants: V, width: 1080, height: 1080 }],
    } as never);
    expect(imgs[0]).toMatchObject({ variants: V, width: 1080, height: 1080 });
  });
});

describe('mediaUrl', () => {
  it('passes URLs through untouched when no media origin is configured', () => {
    expect(mediaUrl(ORIGINAL)).toBe(ORIGINAL);
    expect(mediaUrl(null)).toBeNull();
    expect(mediaOriginOf(ORIGINAL)).toBe(HOST);
    expect(mediaOriginOf('/branding/logo.avif')).toBeNull();
  });
});
