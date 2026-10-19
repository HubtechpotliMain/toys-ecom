import 'reflect-metadata';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PackingService } from '../src/modules/fulfillment/packing/packing.service';
import { computeChargeableWeight } from '../src/modules/shipping/chargeable-weight';
import { validateMeasuredPackage } from '../src/modules/shipping/shipment-package';

/**
 * PackingService.recordMeasuredPackage against a scripted drizzle stub.
 * The service issues, in order: select packing job, select shiprocket booking,
 * update packing job. Each select resolves from the queue below.
 */
function setup(opts: { job?: Record<string, unknown> | null; booking?: Record<string, unknown> | null }) {
  const selects = [opts.job === undefined ? [{ id: 'job-1', packageWeightKg: null }] : opts.job ? [opts.job] : [], opts.booking ? [opts.booking] : []];
  const updates: Array<Record<string, unknown>> = [];
  const chain = (rows: unknown[]) => {
    const c: Record<string, unknown> = {};
    for (const m of ['from', 'where', 'orderBy']) c[m] = () => c;
    c.limit = async () => rows;
    return c;
  };
  const db = {
    select: vi.fn(() => chain(selects.shift() ?? [])),
    update: vi.fn(() => ({
      set: (v: Record<string, unknown>) => {
        updates.push(v);
        return { where: async () => undefined };
      },
    })),
  };
  const engine = { appendNote: vi.fn(async () => undefined) };
  const svc = new PackingService({ db } as never, engine as never, {} as never, {} as never);
  vi.spyOn(svc, 'getPackingJob').mockResolvedValue({ id: 'job-1' } as never);
  return { svc, engine, updates };
}

const next = { weightGrams: 750, lengthCm: 30, widthCm: 20, heightCm: 10 };

describe('package editing', () => {
  it('records a first measurement without needing a reason', async () => {
    const { svc, engine, updates } = setup({});
    await svc.recordMeasuredPackage('o1', next, 'admin-1');
    expect(updates[0]).toMatchObject({ packageWeightKg: '0.750', lengthCm: '30.00', breadthCm: '20.00', heightCm: '10.00' });
    expect(engine.appendNote).toHaveBeenCalledWith(
      'o1',
      expect.stringContaining('Package measured'),
      'admin-1',
      'admin',
      expect.objectContaining({ source: 'package_edit', correction: false }),
    );
  });

  it('requires a reason to correct an existing measurement', async () => {
    const job = { id: 'job-1', packageWeightKg: '0.500', lengthCm: '25.00', breadthCm: '15.00', heightCm: '8.00' };
    const first = setup({ job });
    await expect(first.svc.recordMeasuredPackage('o1', next, 'admin-1')).rejects.toBeInstanceOf(BadRequestException);
    const second = setup({ job });
    await expect(second.svc.recordMeasuredPackage('o1', next, 'admin-1', ' ')).rejects.toMatchObject({
      response: { code: 'CORRECTION_REASON_REQUIRED' },
    });
    expect(first.updates).toHaveLength(0);
    expect(second.updates).toHaveLength(0);
  });

  it('audits previous values, new values, actor and reason on a correction', async () => {
    const job = { id: 'job-1', packageWeightKg: '0.500', lengthCm: '25.00', breadthCm: '15.00', heightCm: '8.00' };
    const { svc, engine } = setup({ job });
    await svc.recordMeasuredPackage('o1', next, 'admin-1', 'Scale was mis-tared');
    const [, note, actor, actorType, meta] = engine.appendNote.mock.calls[0]!;
    expect(note).toContain('Package corrected');
    expect(note).toContain('Scale was mis-tared');
    expect(actor).toBe('admin-1');
    expect(actorType).toBe('admin');
    expect(meta).toMatchObject({
      source: 'package_edit',
      correction: true,
      reason: 'Scale was mis-tared',
      previous: { weightGrams: 500, lengthCm: 25, widthCm: 15, heightCm: 8 },
      next: next,
      units: { weight: 'g', dimensions: 'cm' },
    });
  });

  it('refuses to edit locally once a Shiprocket shipment is booked, and says what to do', async () => {
    const { svc, updates } = setup({ booking: { shiprocketShipmentId: '991', awbCode: 'AWB123', status: 'awb_assigned' } });
    const err = await svc.recordMeasuredPackage('o1', next, 'admin-1', 'Wrong weight').catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.response.code).toBe('PACKAGE_LOCKED_SHIPMENT_BOOKED');
    expect(err.response.message).toMatch(/AWB123/);
    expect(err.response.message).toMatch(/Cancel the booking/);
    expect(updates).toHaveLength(0);
  });

  it('also refuses while a booking is in flight', async () => {
    const { svc } = setup({ booking: { shiprocketShipmentId: null, awbCode: null, status: 'create_pending' } });
    await expect(svc.recordMeasuredPackage('o1', next, 'admin-1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows editing after a failed booking attempt', async () => {
    const { svc, updates } = setup({ booking: { shiprocketShipmentId: null, awbCode: null, status: 'create_failed' } });
    await svc.recordMeasuredPackage('o1', next, 'admin-1');
    expect(updates).toHaveLength(1);
  });
});

describe('measurement validation', () => {
  it.each([
    ['zero', { weightGrams: 0, lengthCm: 1, widthCm: 1, heightCm: 1 }],
    ['negative', { weightGrams: 100, lengthCm: -1, widthCm: 1, heightCm: 1 }],
    ['NaN', { weightGrams: Number.NaN, lengthCm: 1, widthCm: 1, heightCm: 1 }],
    ['Infinity', { weightGrams: 100, lengthCm: Number.POSITIVE_INFINITY, widthCm: 1, heightCm: 1 }],
    ['too heavy', { weightGrams: 50_001, lengthCm: 1, widthCm: 1, heightCm: 1 }],
    ['too long', { weightGrams: 100, lengthCm: 301, widthCm: 1, heightCm: 1 }],
    ['missing', { weightGrams: 100, lengthCm: 1, widthCm: 1 }],
  ])('rejects %s values', (_n, input) => {
    expect(() => validateMeasuredPackage(input)).toThrow(BadRequestException);
  });

  it('accepts a sensible parcel', () => {
    expect(validateMeasuredPackage(next)).toEqual(next);
  });
});

describe('chargeable weight', () => {
  it('bills the larger of actual and volumetric weight, rounded up to a 0.5 kg slab', () => {
    // 30x20x10 = 6000 cm³ / 5000 = 1.2 kg volumetric > 0.75 kg actual
    expect(computeChargeableWeight(next)).toMatchObject({
      actualKg: 0.75,
      volumetricKg: 1.2,
      billableKg: 1.2,
      chargeableKg: 1.5,
      basis: 'volumetric',
      estimated: true,
    });
    expect(computeChargeableWeight({ weightGrams: 2200, lengthCm: 10, widthCm: 10, heightCm: 10 })).toMatchObject({
      volumetricKg: 0.2,
      chargeableKg: 2.5,
      basis: 'actual',
    });
  });

  it('never rounds an exact slab boundary up a slab, and has a 0.5 kg floor', () => {
    expect(computeChargeableWeight({ weightGrams: 1500, lengthCm: 1, widthCm: 1, heightCm: 1 }).chargeableKg).toBe(1.5);
    expect(computeChargeableWeight({ weightGrams: 50, lengthCm: 1, widthCm: 1, heightCm: 1 }).chargeableKg).toBe(0.5);
  });
});
