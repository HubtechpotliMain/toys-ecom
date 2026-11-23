import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ProductCompleteService } from '../src/modules/ai/services/product-complete.service';

/**
 * The "generate complete" job writes AI text and specifications straight to the
 * live product. Since 23 Nov 2026 it is refused unless
 * AI_PRODUCT_COMPLETE_LIVE_WRITES=true, before any product is read or written.
 */
function make(liveWrites: boolean) {
  const findProducts = vi.fn(async () => []);
  const svc = new ProductCompleteService(
    { findProducts } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { hasLiveProvider: () => true } as never,
    { ai: { productCompleteLiveWrites: liveWrites } } as never,
  );
  return { svc, findProducts };
}

describe('ProductCompleteService live-write switch', () => {
  it('refuses the job while the switch is off', async () => {
    const { svc, findProducts } = make(false);
    await expect(svc.generateComplete('p1', 'admin')).rejects.toBeInstanceOf(ForbiddenException);
    expect(findProducts).not.toHaveBeenCalled();
  });

  it('runs the job when the owner turns the switch on', async () => {
    const { svc, findProducts } = make(true);
    await expect(svc.generateComplete('p1', 'admin')).rejects.toThrow('Product not found');
    expect(findProducts).toHaveBeenCalledWith(['p1']);
  });
});
