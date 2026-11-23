import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorefrontProductRevalidator } from '../src/common/storefront-product-revalidator';

/**
 * A product edit must reach the storefront without waiting out its 300 s
 * fetch cache, but the wizard saves one product in several calls and a bulk
 * edit touches hundreds — so the signals are batched.
 */
describe('StorefrontProductRevalidator', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(over: Partial<ConstructorParameters<typeof StorefrontProductRevalidator>[0]> = {}) {
    const revalidate = vi.fn(async () => undefined);
    const resolveSlugs = vi.fn(async (ids: string[]) => ids.map((id) => `slug-${id}`));
    const warn = vi.fn();
    const r = new StorefrontProductRevalidator({ delayMs: 5000, resolveSlugs, revalidate, warn, ...over });
    return { r, revalidate, resolveSlugs, warn };
  }

  it('collapses several saves of one product into one revalidation', async () => {
    const { r, revalidate, resolveSlugs } = setup();
    r.schedule('p1');
    await vi.advanceTimersByTimeAsync(3000);
    r.schedule('p1');
    await vi.advanceTimersByTimeAsync(3000);
    // The second save restarted the quiet period.
    expect(revalidate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2500);
    expect(resolveSlugs).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledWith(['product:slug-p1']);
  });

  it('sends one tag per product for a small batch', async () => {
    const { r, revalidate } = setup();
    r.schedule('a');
    r.schedule('b');
    await vi.advanceTimersByTimeAsync(5000);
    expect(revalidate).toHaveBeenCalledWith(['product:slug-a', 'product:slug-b']);
  });

  it('falls back to the blanket product tag for a bulk edit', async () => {
    const { r, revalidate, resolveSlugs } = setup({ maxPerProductTags: 3 });
    ['a', 'b', 'c', 'd'].forEach((id) => r.schedule(id));
    await vi.advanceTimersByTimeAsync(5000);
    expect(resolveSlugs).not.toHaveBeenCalled();
    expect(revalidate).toHaveBeenCalledWith(['product']);
  });

  it('does nothing when no slug resolves', async () => {
    const { r, revalidate } = setup({ resolveSlugs: async () => [] });
    r.schedule('gone');
    await vi.advanceTimersByTimeAsync(5000);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it('never throws when the lookup or the storefront fails', async () => {
    const failingLookup = setup({
      resolveSlugs: async () => {
        throw new Error('db down');
      },
    });
    failingLookup.r.schedule('p1');
    await expect(failingLookup.r.flush()).resolves.toEqual([]);
    expect(failingLookup.warn).toHaveBeenCalledWith(expect.stringContaining('db down'));

    const failingWeb = setup({
      revalidate: async () => {
        throw new Error('502');
      },
    });
    failingWeb.r.schedule('p1');
    await expect(failingWeb.r.flush()).resolves.toEqual([]);
  });

  it('ignores an empty id and an empty flush', async () => {
    const { r, revalidate } = setup();
    r.schedule('');
    await expect(r.flush()).resolves.toEqual([]);
    expect(revalidate).not.toHaveBeenCalled();
  });
});
