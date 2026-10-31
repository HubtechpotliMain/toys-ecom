import { describe, expect, it, vi } from 'vitest';
import { ProductViewAssembler } from '../src/modules/pim/product-view.assembler';
import { CatalogRepository } from '../src/modules/catalog/catalog.repository';

// Badges must be backed by a recorded fact: a licence or partner flag for
// "Genuine Product", a BIS number for "BIS Certified", real orders for
// "Bestseller".

const assembler = new ProductViewAssembler({ db: {} } as never, {} as never, {} as never, {} as never);
const codes = (b: Array<{ code: string }>) => b.map((x) => x.code);
const compliance = (over: Record<string, unknown> = {}) =>
  ({ bisNumber: null, licenseNumber: null, ...over }) as never;

describe('PDP trust badges', () => {
  it('does not claim "Genuine Product" for an unbranded or unlicensed item', () => {
    expect(codes(assembler.autoTrust(compliance(), null))).not.toContain('genuine');
    expect(codes(assembler.autoTrust(compliance(), { isOfficialPartner: false }))).not.toContain('genuine');
    expect(codes(assembler.autoTrust(compliance({ licenseNumber: '   ' }), null))).not.toContain('genuine');
  });

  it('shows "Genuine Product" for an official-partner brand or a recorded licence', () => {
    expect(codes(assembler.autoTrust(compliance(), { isOfficialPartner: true }))).toContain('genuine');
    expect(codes(assembler.autoTrust(compliance({ licenseNumber: 'LIC-123' }), null))).toContain('genuine');
  });

  it('shows "BIS Certified" only with a BIS number, and keeps the service badges', () => {
    expect(codes(assembler.autoTrust(compliance(), null))).toEqual(['easy_returns', 'secure_payment', 'fast_delivery']);
    expect(codes(assembler.autoTrust(compliance({ bisNumber: 'R-41012345' }), null))[0]).toBe('bis');
  });
});

describe('listing "Bestseller" flag', () => {
  const repoWith = (execute: ReturnType<typeof vi.fn>) =>
    new CatalogRepository({ db: { execute } } as never, {} as never);

  it('comes from units sold in real orders, not from the featured flag', async () => {
    const execute = vi.fn().mockResolvedValue([{ product_id: 'p1' }, { product_id: 'p2' }]);
    const ids = await repoWith(execute).bestSellerIds();
    expect([...ids]).toEqual(['p1', 'p2']);
    const query = JSON.stringify(execute.mock.calls[0]![0]);
    expect(query).toMatch(/order_items/);
    expect(query).toMatch(/'confirmed', 'shipped', 'delivered'/);
    expect(query).toMatch(/30 days/);
    expect(query).not.toMatch(/is_featured/);
  });

  it('caches the set instead of querying on every listing', async () => {
    const execute = vi.fn().mockResolvedValue([{ product_id: 'p1' }]);
    const repo = repoWith(execute);
    await repo.bestSellerIds();
    await repo.bestSellerIds();
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('shows no badge when the query fails, rather than a wrong one', async () => {
    const ids = await repoWith(vi.fn().mockRejectedValue(new Error('db down'))).bestSellerIds();
    expect(ids.size).toBe(0);
  });
});
