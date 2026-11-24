import { describe, expect, it, vi } from 'vitest';
import { attachUploadVariants, collectUploadUrls } from '../src/modules/cms/media-url-variants';
import { MediaVariantsLookupService } from '../src/modules/cms/media-variants-lookup.service';

const HOST = 'https://pub-464047ea22fc4a1fa55c05f30301a867.r2.dev';
const AGE = `${HOST}/uploads/1786804672942-ChatGPT_Image.png`;
const CAT = `${HOST}/uploads/1790000000000-cat.png`;
const CARD = `${HOST}/uploads/1795266017144-car.webp`;
const V = { small: `${HOST}/variants/a/small-1.png`, webp: `${HOST}/variants/a/webp-1.webp` };

const payload = () => ({
  ageGroups: [{ id: '1', name: '0–12 Months', imageUrl: AGE, mobileImageUrl: AGE, description: AGE }],
  shopByCategory: { items: [{ slug: 'x', image: CAT, href: '/categories/x' }] },
  featuredProducts: [{ id: 'p', thumbnailUrl: CARD, thumbnail: { small: 's', blurHash: null } }],
  external: { imageUrl: 'https://example.com/uploads/a.png?x=1 y' },
});

describe('collectUploadUrls', () => {
  it('finds upload URLs under image-like keys only, once each', () => {
    const urls = collectUploadUrls(payload());
    expect([...urls].sort()).toEqual([AGE, CAT].sort());
  });

  it('skips product card thumbnails, which already carry renditions', () => {
    expect(collectUploadUrls(payload()).has(CARD)).toBe(false);
  });
});

describe('attachUploadVariants', () => {
  it('adds a sibling …Variants map next to each image field that has renditions', () => {
    const out = attachUploadVariants(payload(), new Map([[AGE, V]]));
    expect(out.ageGroups[0]).toMatchObject({ imageUrl: AGE, imageUrlVariants: V, mobileImageUrlVariants: V });
    // A non-image field holding the same string is left alone.
    expect('descriptionVariants' in out.ageGroups[0]!).toBe(false);
    expect('imageVariants' in out.shopByCategory.items[0]!).toBe(false);
  });

  it('never mutates the input and keeps untouched branches by reference', () => {
    const input = payload();
    const snapshot = JSON.stringify(input);
    const out = attachUploadVariants(input, new Map([[CAT, V]]));
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(out.shopByCategory.items[0]).toMatchObject({ imageVariants: V });
    expect(out.ageGroups).toBe(input.ageGroups);
    expect(out.featuredProducts).toBe(input.featuredProducts);
  });

  it('returns the same object when nothing matches', () => {
    const input = payload();
    expect(attachUploadVariants(input, new Map())).toBe(input);
  });
});

describe('MediaVariantsLookupService', () => {
  function fakeDb(rows: Array<{ assetUrl: string; variantType: string; variantUrl: string }>) {
    const where = vi.fn().mockResolvedValue(rows);
    const chain = { from: () => chain, innerJoin: () => chain, where };
    const select = vi.fn(() => chain);
    return { drizzle: { db: { select } }, select, where };
  }

  it('makes one query per payload and memoises hits and misses', async () => {
    const db = fakeDb([
      { assetUrl: AGE, variantType: 'small', variantUrl: V.small },
      { assetUrl: AGE, variantType: 'webp', variantUrl: V.webp },
      { assetUrl: AGE, variantType: 'not-a-type', variantUrl: 'x' },
    ]);
    const svc = new MediaVariantsLookupService(db.drizzle as never);
    const first = await svc.withVariants(payload());
    expect(first.ageGroups[0]!.imageUrlVariants).toEqual(V);
    expect(db.select).toHaveBeenCalledTimes(1);

    await svc.withVariants(payload());
    expect(db.select).toHaveBeenCalledTimes(1); // AGE and CAT (a miss) are both memoised
  });

  it('returns the payload unchanged when the lookup fails', async () => {
    const where = vi.fn().mockRejectedValue(new Error('db down'));
    const chain = { from: () => chain, innerJoin: () => chain, where };
    const svc = new MediaVariantsLookupService({ db: { select: () => chain } } as never);
    const input = payload();
    await expect(svc.withVariants(input)).resolves.toBe(input);
  });
});
