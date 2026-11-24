// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createRecommendationBatcher } from '../recommendation-batcher';
import { ApiClientError } from '../api-client';

const ok = (block: string) => ({ success: true, data: { block, products: [] }, error: null }) as never;

describe('createRecommendationBatcher', () => {
  it('combines requests made together into one batch call', async () => {
    const single = vi.fn();
    const fetchBatch = vi.fn(async (keys: string[]) =>
      Object.fromEntries(keys.map((k) => [k, { block: k.split(':')[0]!, products: [] }])),
    );
    const get = createRecommendationBatcher(single, fetchBatch);
    const results = await Promise.all([
      get('related', { productId: 'p1', limit: 8 }, null, 'g1'),
      get('same_brand', { productId: 'p1', limit: 8 }, null, 'g1'),
      get('frequently_bought_together', { productId: 'p1', limit: 3 }, null, 'g1'),
      get('related', { productId: 'p1', limit: 8 }, null, 'g1'), // duplicate shares the answer
    ]);
    expect(fetchBatch).toHaveBeenCalledTimes(1);
    expect(fetchBatch.mock.calls[0]![0]).toEqual(['related:8', 'same_brand:8', 'frequently_bought_together:3']);
    expect(single).not.toHaveBeenCalled();
    expect(results.map((r) => r.data!.block)).toEqual(['related', 'same_brand', 'frequently_bought_together', 'related']);
  });

  it('sends a lone request as the ordinary single call', async () => {
    const single = vi.fn(async (s: string) => ok(s));
    const fetchBatch = vi.fn();
    const get = createRecommendationBatcher(single, fetchBatch);
    await get('trending', { limit: 8 });
    expect(single).toHaveBeenCalledTimes(1);
    expect(fetchBatch).not.toHaveBeenCalled();
  });

  it('never mixes products or shoppers in one batch', async () => {
    const single = vi.fn(async (s: string) => ok(s));
    const fetchBatch = vi.fn();
    const get = createRecommendationBatcher(single, fetchBatch);
    await Promise.all([get('related', { productId: 'p1' }, null, 'g1'), get('related', { productId: 'p2' }, null, 'g1')]);
    expect(fetchBatch).not.toHaveBeenCalled();
    expect(single).toHaveBeenCalledTimes(2);
  });

  it('falls back to single calls when the API has no batch endpoint, then stops batching', async () => {
    const single = vi.fn(async (s: string) => ok(s));
    const fetchBatch = vi.fn(async () => {
      throw new ApiClientError('Not found', 404);
    });
    const get = createRecommendationBatcher(single, fetchBatch);
    const r = await Promise.all([get('related', { productId: 'p1' }), get('same_brand', { productId: 'p1' })]);
    expect(r.map((x) => x.data!.block)).toEqual(['related', 'same_brand']);
    expect(single).toHaveBeenCalledTimes(2);

    await Promise.all([get('related', { productId: 'p1' }), get('same_brand', { productId: 'p1' })]);
    expect(fetchBatch).toHaveBeenCalledTimes(1); // switched off after the 404
    expect(single).toHaveBeenCalledTimes(4);
  });

  it('retries on its own a strategy the batch could not answer', async () => {
    const single = vi.fn(async (s: string) => ok(s));
    const fetchBatch = vi.fn(async () => ({ 'related:8': { block: 'related', products: [] }, 'same_brand:8': { error: true as const } }));
    const get = createRecommendationBatcher(single, fetchBatch);
    const r = await Promise.all([get('related', { productId: 'p1' }), get('same_brand', { productId: 'p1' })]);
    expect(r.map((x) => x.data!.block)).toEqual(['related', 'same_brand']);
    expect(single).toHaveBeenCalledTimes(1);
    expect(single.mock.calls[0]![0]).toBe('same_brand');
  });
});
