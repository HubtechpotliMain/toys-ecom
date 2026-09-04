import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { MarketingService } from '../src/modules/marketing/marketing.service';

/**
 * Coupon start/expiry arrive from the admin form as ISO strings (validated by
 * @IsDateString); the Drizzle timestamp columns need Date objects. Passing the
 * string through crashed the driver mapper ("value.toISOString is not a
 * function"), so every coupon with a date was a 500. The service must coerce.
 */
class FakeRepo {
  rows: Array<Record<string, unknown>> = [];
  async findCouponByCodeAnyState() {
    return [];
  }
  async findCouponById(id: string) {
    return this.rows.filter((r) => r.id === id);
  }
  async createCoupon(d: Record<string, unknown>) {
    for (const k of ['startsAt', 'expiresAt']) {
      if (d[k] != null && !(d[k] instanceof Date)) throw new TypeError('value.toISOString is not a function');
    }
    const row = { id: 'c1', ...d };
    this.rows.push(row);
    return [row];
  }
  async updateCoupon(id: string, d: Record<string, unknown>) {
    for (const k of ['startsAt', 'expiresAt']) {
      if (d[k] != null && !(d[k] instanceof Date)) throw new TypeError('value.toISOString is not a function');
    }
    const row = this.rows.find((r) => r.id === id)!;
    Object.assign(row, d);
    return [row];
  }
  async setCouponApplicability() {}
}

const svc = (repo: FakeRepo) => new MarketingService(repo as never, null as never, null as never, null as never, null as never);

describe('MarketingService coupon dates', () => {
  it('coerces ISO strings to Date on create and update', async () => {
    const repo = new FakeRepo();
    const s = svc(repo);
    const c = await s.createCoupon({ code: 'dated', type: 'fixed', value: 10, startsAt: '2026-09-01T00:00:00.000Z', expiresAt: '2026-12-31T00:00:00.000Z' }, 'admin');
    expect(c!.startsAt).toBeInstanceOf(Date);
    expect(c!.code).toBe('DATED');
    const u = await s.updateCoupon('c1', { expiresAt: '2027-01-31T00:00:00.000Z' }, 'admin');
    expect((u!.expiresAt as Date).toISOString()).toBe('2027-01-31T00:00:00.000Z');
  });

  it('rejects expiry before start and unparsable dates', async () => {
    const s = svc(new FakeRepo());
    await expect(
      s.createCoupon({ code: 'bad', type: 'fixed', value: 1, startsAt: '2026-12-01T00:00:00Z', expiresAt: '2026-11-01T00:00:00Z' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(s.createCoupon({ code: 'bad2', type: 'fixed', value: 1, expiresAt: 'tomorrow-ish' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('clears a date with null / empty string', async () => {
    const repo = new FakeRepo();
    const s = svc(repo);
    await s.createCoupon({ code: 'clear', type: 'fixed', value: 1, expiresAt: '2026-12-31T00:00:00Z' });
    const u = await s.updateCoupon('c1', { expiresAt: '' }, 'admin');
    expect(u!.expiresAt).toBeNull();
  });
});
