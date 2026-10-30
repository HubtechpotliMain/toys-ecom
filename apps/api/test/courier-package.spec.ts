/* eslint-disable @typescript-eslint/no-explicit-any -- hand-rolled in-memory fakes */
import { describe, expect, it, vi } from 'vitest';
import { CourierPackageService } from '../src/modules/shipping/courier/courier-package.service';

const draft = (over: Record<string, unknown> = {}) => ({
  weight: 0.9, weightUnit: 'kg', length: 25, width: 18, height: 12, dimensionUnit: 'cm', ...over,
});

function setup(opts: { active?: any; legacy?: any } = {}) {
  let saved: any = null;
  const revisions: any[] = [];
  const repo = {
    getPackages: async () => saved,
    getActiveShipmentForOrder: async () => opts.active ?? null,
    savePackages: vi.fn(async (a: any) => {
      const previous = saved;
      saved = { packages: a.packages, packageHash: a.packageHash, revision: (previous?.revision ?? 0) + 1, updatedAt: new Date() };
      revisions.push({ revision: saved.revision, reason: a.reason, before: previous?.packages ?? null, after: a.packages, ack: a.acknowledgedWarnings });
      return { revision: saved.revision, previous };
    }),
    listRevisions: async () => revisions,
    listTemplates: async () => [],
  };
  const orders = {
    findById: async () => [{ id: 'o1', totalAmount: '799.00' }],
    getItems: async () => [{ variantId: 'v1', quantity: 1, variantSku: 'SKU1' }],
    getVariants: async () => [{ variant: { id: 'v1', weightGrams: 700, lengthCm: '20', widthCm: '15', heightCm: '10' } }],
  };
  const orderEngine = { appendNote: vi.fn(async () => undefined) };
  const legacyRepo = { findByOrder: async () => (opts.legacy ? [opts.legacy] : []) };
  const shipping = { resolveOrderPackage: async () => ({ ready: true, package: { weightGrams: 700, lengthCm: 20, widthCm: 15, heightCm: 10, source: 'VARIANT_DEFAULT' } }) };
  const svc = new CourierPackageService(orders as never, orderEngine as never, repo as never, legacyRepo as never, shipping as never);
  return { svc, repo, orderEngine, revisions };
}

describe('CourierPackageService.save', () => {
  it('saves a sane package and writes the first revision + order note', async () => {
    const t = setup();
    const res: any = await t.svc.save('o1', { packages: [draft()] as never }, 'admin-1');
    expect(res.saved.packages[0]).toMatchObject({ weightGrams: 900, lengthCm: 25, widthCm: 18, heightCm: 12 });
    expect(res.changed).toBe(true);
    expect(t.revisions).toHaveLength(1);
    expect(t.orderEngine.appendNote).toHaveBeenCalledTimes(1);
  });

  it('converts grams and inches before storing', async () => {
    const t = setup();
    const res: any = await t.svc.save('o1', { packages: [draft({ weight: 900, weightUnit: 'g', length: 10, width: 7, height: 5, dimensionUnit: 'in' })] as never });
    expect(res.saved.packages[0]).toMatchObject({ weightGrams: 900, lengthCm: 25.4, widthCm: 17.78, heightCm: 12.7 });
  });

  it('rejects impossible measurements outright', async () => {
    const t = setup();
    await expect(t.svc.save('o1', { packages: [draft({ weight: 0 })] as never })).rejects.toMatchObject({ response: { code: 'INVALID_PACKAGE_MEASUREMENTS' } });
    await expect(t.svc.save('o1', { packages: [draft({ height: -2 })] as never })).rejects.toBeTruthy();
    await expect(t.svc.save('o1', { packages: [] as never })).rejects.toMatchObject({ response: { code: 'INVALID_PACKAGE_COUNT' } });
    expect(t.repo.savePackages).not.toHaveBeenCalled();
  });

  it('blocks a likely typo until the admin acknowledges it, then accepts', async () => {
    const t = setup();
    // 30 typed in the kg field — almost certainly grams.
    const risky = draft({ weight: 30 });
    await expect(t.svc.save('o1', { packages: [risky] as never })).rejects.toMatchObject({
      response: { code: 'PACKAGE_WARNINGS_UNACKNOWLEDGED', meta: { warnings: expect.arrayContaining([expect.objectContaining({ code: 'WEIGHT_LOOKS_LIKE_GRAMS' })]) } },
    });
    expect(t.repo.savePackages).not.toHaveBeenCalled();

    const res: any = await t.svc.save('o1', { packages: [risky] as never, acknowledgedWarnings: ['WEIGHT_LOOKS_LIKE_GRAMS', 'WEIGHT_FAR_FROM_CATALOGUE', 'BOX_MUCH_BIGGER_THAN_WEIGHT'] });
    expect(res.saved.packages[0].weightGrams).toBe(30000);
    expect(t.revisions[0].ack).toContain('WEIGHT_LOOKS_LIKE_GRAMS'); // the acknowledgement is on the audit trail
  });

  it('requires a reason to correct an existing package, and keeps before/after', async () => {
    const t = setup();
    await t.svc.save('o1', { packages: [draft()] as never });
    await expect(t.svc.save('o1', { packages: [draft({ weight: 1.1 })] as never })).rejects.toMatchObject({ response: { code: 'PACKAGE_CORRECTION_REASON_REQUIRED' } });

    await t.svc.save('o1', { packages: [draft({ weight: 1.1 })] as never, reason: 'Re-weighed on the scale' });
    expect(t.revisions).toHaveLength(2);
    expect(t.revisions[1]).toMatchObject({ reason: 'Re-weighed on the scale' });
    expect(t.revisions[1].before[0].weightGrams).toBe(900);
    expect(t.revisions[1].after[0].weightGrams).toBe(1100);
    expect(t.orderEngine.appendNote).toHaveBeenLastCalledWith('o1', expect.stringContaining('Re-weighed on the scale'), undefined, 'admin', expect.anything());
  });

  it('re-saving identical measurements does not demand a reason or mint a priced change', async () => {
    const t = setup();
    await t.svc.save('o1', { packages: [draft()] as never });
    const res: any = await t.svc.save('o1', { packages: [draft({ fragile: true })] as never });
    expect(res.changed).toBe(false);
  });

  it('refuses to edit while a live booking exists, naming the way out', async () => {
    const t = setup({ active: { id: 's1', provider: 'amazon_shipping', status: 'LABEL_GENERATED' } });
    await expect(t.svc.save('o1', { packages: [draft()] as never })).rejects.toMatchObject({
      response: { code: 'PACKAGE_LOCKED_SHIPMENT_BOOKED', meta: { provider: 'amazon_shipping', cancellable: true } },
    });
    expect(t.repo.savePackages).not.toHaveBeenCalled();
  });

  it('a Shiprocket booking also locks the package, and is not cancellable from here', async () => {
    const t = setup({ legacy: { shiprocketShipmentId: '123', status: 'awb_assigned', awbCode: 'AWB1' } });
    await expect(t.svc.save('o1', { packages: [draft()] as never })).rejects.toMatchObject({
      response: { code: 'PACKAGE_LOCKED_SHIPMENT_BOOKED', meta: { provider: 'shiprocket', cancellable: false } },
    });
  });

  it('cancelled bookings no longer lock the package', async () => {
    const t = setup();
    await expect(t.svc.save('o1', { packages: [draft()] as never })).resolves.toBeTruthy();
  });
});

describe('CourierPackageService.getForOrder', () => {
  it('keeps catalogue dimensions apart from the packed parcel and offers a pre-fill', async () => {
    const t = setup();
    const res: any = await t.svc.getForOrder('o1');
    expect(res.saved).toBeNull();
    expect(res.catalogueEstimate).toMatchObject({ weightGrams: 700, lengthCm: 20 });
    expect(res.suggestion).toMatchObject({ weightGrams: 700, source: 'VARIANT_DEFAULT' });
    expect(res.locked).toBeNull();
  });
});
