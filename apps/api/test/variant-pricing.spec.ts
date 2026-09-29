import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { PricingService } from '../src/modules/pricing/pricing.service';

/**
 * Variant MRP regression suite.
 *
 * The bug this locks down: an admin changed a variant's MRP, the row appeared
 * to accept it, and the old value came back on reload. Three separate defects
 * produced that, and each has a test here:
 *
 *  1. A single-field patch (MRP only) must persist MRP and touch nothing else —
 *     it must not blank the selling price, compare-at or cost.
 *  2. Saving one variant must never change another variant's pricing.
 *  3. A rejected row must not leave earlier rows written: the previous loop
 *     wrote as it went and threw on the first bad item, so a multi-variant
 *     "Save pricing" could half-persist and report a 500.
 *
 * Plus: validation now runs against the MERGED row (stored + patch), so an
 * MRP-only edit is still checked against the stored selling price instead of
 * skipping the rule entirely.
 */

type Row = {
  id: string;
  sku: string;
  productId: string;
  price: string | null;
  compareAtPrice: string | null;
  mrp: string | null;
  costPrice: string | null;
};

const VARIANT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const VARIANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeRepo(rows: Row[]) {
  const store = new Map(rows.map((r) => [r.id, { ...r }]));
  const applied: Array<{ variantId: string; patch: Record<string, string | null> }> = [];
  const history: Array<{ entityId: string; oldValue: unknown; newValue: unknown }> = [];
  const dirtied: string[][] = [];

  return {
    store,
    applied,
    history,
    dirtied,
    findVariantsForPricing: (ids: string[]) =>
      Promise.resolve(ids.filter((id) => store.has(id)).map((id) => ({ ...store.get(id)! }))),
    applyVariantPricing: (
      writes: Array<{ variantId: string; patch: Record<string, string | null>; history: Record<string, unknown> }>,
    ) => {
      // Mirrors the real transaction: every write lands, or none does.
      for (const w of writes) {
        applied.push({ variantId: w.variantId, patch: w.patch });
        history.push({
          entityId: w.variantId,
          oldValue: w.history.oldValue,
          newValue: w.history.newValue,
        });
        Object.assign(store.get(w.variantId)!, w.patch);
      }
      return Promise.resolve(writes.length);
    },
    markProductsDirtyForVariants: (ids: string[]) => {
      dirtied.push(ids);
      return Promise.resolve();
    },
  };
}

const baseRows = (): Row[] => [
  { id: VARIANT_A, sku: 'CAR-RED', productId: 'p1', price: '1499.00', compareAtPrice: null, mrp: '1999.00', costPrice: '900.00' },
  { id: VARIANT_B, sku: 'CAR-BLUE', productId: 'p1', price: '1699.00', compareAtPrice: null, mrp: '2199.00', costPrice: '1000.00' },
];

describe('bulkUpdateVariantPricing', () => {
  let repo: ReturnType<typeof makeRepo>;
  let service: PricingService;

  beforeEach(() => {
    repo = makeRepo(baseRows());
    service = new PricingService(repo as never, {} as never);
  });

  it('TEST 1 — an MRP-only change persists MRP and leaves every other field alone', async () => {
    const res = await service.bulkUpdateVariantPricing(
      [{ variantId: VARIANT_A, mrp: '2499' }],
      'admin-1',
    );

    expect(res).toEqual({ updatedCount: 1 });
    expect(repo.applied).toEqual([{ variantId: VARIANT_A, patch: { mrp: '2499.00' } }]);
    // Selling price, compare-at and cost are absent from the patch, so the
    // stored values survive rather than being overwritten with null.
    expect(repo.store.get(VARIANT_A)).toMatchObject({
      price: '1499.00',
      mrp: '2499.00',
      costPrice: '900.00',
    });
  });

  it('TEST 2 — saving variant A does not touch variant B', async () => {
    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, mrp: '2499' }], 'admin-1');

    expect(repo.applied.map((w) => w.variantId)).toEqual([VARIANT_A]);
    expect(repo.store.get(VARIANT_B)).toMatchObject({ price: '1699.00', mrp: '2199.00' });
  });

  it('TEST 3 — variant B changes independently, with its own MRP', async () => {
    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_B, mrp: '2599' }], 'admin-1');

    expect(repo.store.get(VARIANT_A)!.mrp).toBe('1999.00');
    expect(repo.store.get(VARIANT_B)!.mrp).toBe('2599.00');
  });

  it('TEST 4 — the selling price changes independently of MRP', async () => {
    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, price: '1299' }], 'admin-1');

    expect(repo.applied).toEqual([{ variantId: VARIANT_A, patch: { price: '1299.00' } }]);
    expect(repo.store.get(VARIANT_A)!.mrp).toBe('1999.00');
  });

  it('TEST 5 — MRP and selling price change together', async () => {
    await service.bulkUpdateVariantPricing(
      [{ variantId: VARIANT_A, price: '1799', mrp: '2499' }],
      'admin-1',
    );

    expect(repo.store.get(VARIANT_A)).toMatchObject({ price: '1799.00', mrp: '2499.00' });
  });

  it('validates an MRP-only patch against the STORED selling price', async () => {
    // 999 MRP under the stored 1499 price. The old code compared the patch to
    // itself, saw no price in it, and let this through.
    await expect(
      service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, mrp: '999' }], 'admin-1'),
    ).rejects.toThrow(BadRequestException);
    expect(repo.applied).toEqual([]);
  });

  it('validates a price-only patch against the STORED MRP', async () => {
    await expect(
      service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, price: '2500' }], 'admin-1'),
    ).rejects.toThrow(BadRequestException);
    expect(repo.applied).toEqual([]);
  });

  it('writes nothing at all when any row in the batch is invalid', async () => {
    await expect(
      service.bulkUpdateVariantPricing(
        [
          { variantId: VARIANT_A, price: '1299', mrp: '1999' }, // valid
          { variantId: VARIANT_B, price: '9999', mrp: '2199' }, // sell > MRP
        ],
        'admin-1',
      ),
    ).rejects.toThrow(BadRequestException);

    // The valid first row must NOT have been persisted.
    expect(repo.applied).toEqual([]);
    expect(repo.store.get(VARIANT_A)).toMatchObject({ price: '1499.00', mrp: '1999.00' });
  });

  it('clears MRP when the field is explicitly emptied, and only then', async () => {
    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, mrp: null }], 'admin-1');
    expect(repo.applied).toEqual([{ variantId: VARIANT_A, patch: { mrp: null } }]);

    repo.applied.length = 0;
    // An absent key is "leave alone", not "clear".
    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, price: '1499' }], 'admin-1');
    expect(repo.applied[0]!.patch).not.toHaveProperty('mrp');
  });

  it('rejects non-numeric, negative and out-of-range MRP without writing', async () => {
    for (const mrp of ['abc', '-5', '99999999999999']) {
      await expect(
        service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, mrp }], 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    }
    expect(repo.applied).toEqual([]);
  });

  it('rejects an empty selling price rather than writing NULL into a NOT NULL column', async () => {
    await expect(
      service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, price: '' }], 'admin-1'),
    ).rejects.toThrow(BadRequestException);
    expect(repo.applied).toEqual([]);
  });

  it('keeps money as a fixed-scale decimal string — never a float', async () => {
    await service.bulkUpdateVariantPricing(
      [{ variantId: VARIANT_A, price: '1499.5', mrp: '1999.456' }],
      'admin-1',
    );
    const patch = repo.applied[0]!.patch;
    expect(patch.price).toBe('1499.50');
    expect(patch.mrp).toBe('1999.46');
    expect(typeof patch.mrp).toBe('string');
  });

  it('404s on an unknown variant instead of silently skipping it', async () => {
    await expect(
      service.bulkUpdateVariantPricing(
        [{ variantId: '11111111-1111-4111-8111-111111111111', mrp: '999' }],
        'admin-1',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('flags the owning product as having unpublished changes', async () => {
    // Without this the wizard shows a dead "Published ✓" and the corrected
    // price can never reach the storefront.
    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, mrp: '2499' }], 'admin-1');
    expect(repo.dirtied).toEqual([[VARIANT_A]]);
  });

  it('records the previous values in pricing history, not just the new ones', async () => {
    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, mrp: '2499' }], 'admin-1');
    expect(JSON.parse(repo.history[0]!.oldValue as string)).toMatchObject({ mrp: '1999.00' });
    expect(JSON.parse(repo.history[0]!.newValue as string)).toMatchObject({ mrp: '2499.00' });
  });

  it('is a no-op for an empty batch', async () => {
    expect(await service.bulkUpdateVariantPricing([], 'admin-1')).toEqual({ updatedCount: 0 });
    expect(repo.dirtied).toEqual([]);
  });

  it('TEST 9 — a variant with no MRP at all keeps working (legacy products)', async () => {
    repo = makeRepo([
      { id: VARIANT_A, sku: 'LEGACY', productId: 'p2', price: '499.00', compareAtPrice: null, mrp: null, costPrice: null },
    ]);
    service = new PricingService(repo as never, {} as never);

    await service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, price: '449' }], 'admin-1');
    expect(repo.store.get(VARIANT_A)).toMatchObject({ price: '449.00', mrp: null });
  });

  it('falls back to compare_at_price as MRP for rows migrated before the mrp column existed', async () => {
    repo = makeRepo([
      { id: VARIANT_A, sku: 'OLD', productId: 'p3', price: '499.00', compareAtPrice: '800.00', mrp: null, costPrice: null },
    ]);
    service = new PricingService(repo as never, {} as never);

    // 900 > the legacy 800 MRP, so it must be refused.
    await expect(
      service.bulkUpdateVariantPricing([{ variantId: VARIANT_A, price: '900' }], 'admin-1'),
    ).rejects.toThrow(BadRequestException);
  });
});
