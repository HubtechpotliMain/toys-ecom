import { describe, expect, it, beforeEach } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { calculateOrderTotals } from '@repo/utils';
import { CouponEngineService } from '../src/modules/marketing/engines/coupon-engine.service';
import { DiscountCalculatorService } from '../src/modules/marketing/engines/discount-calculator.service';

/**
 * Coupon rules as the checkout depends on them. The cart calls
 * CouponEngineService.validate with the SERVER-computed subtotal and takes
 * `discount` from the result; nothing the browser sends can change it.
 *
 * The fake repository reproduces `findCouponByCode`'s WHERE clause (active,
 * not deleted, inside the start/expiry window) and the atomic
 * `recordCouponUsageAtomic` (ledger insert ON CONFLICT (coupon, order) DO
 * NOTHING + counter increment in one transaction).
 */

interface Coupon {
  id: string;
  code: string;
  type: string;
  category: string;
  value: string;
  minOrderAmount: string | null;
  maxDiscount: string | null;
  usageLimit: number | null;
  usageCount: number;
  perUserLimit: number | null;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
  deletedAt: Date | null;
  buyX?: number | null;
  getY?: number | null;
}

class FakeRepo {
  coupons: Coupon[] = [];
  usage: Array<{ couponId: string; userId: string; orderId: string; discountAmount: string }> = [];
  orders = new Map<string, number>();
  applicability = new Map<string, Array<{ entityType: string; entityId: string }>>();

  async findCouponByCode(code: string) {
    const now = Date.now();
    return this.coupons.filter(
      (c) =>
        c.code === code.toUpperCase() &&
        c.isActive &&
        !c.deletedAt &&
        (!c.startsAt || c.startsAt.getTime() < now) &&
        (!c.expiresAt || c.expiresAt.getTime() > now),
    );
  }
  async getCouponApplicability(couponId: string) {
    return this.applicability.get(couponId) ?? [];
  }
  async countUserCouponUsage(couponId: string, userId: string) {
    return [{ count: this.usage.filter((u) => u.couponId === couponId && u.userId === userId).length }];
  }
  async countUserOrders(userId: string) {
    return [{ count: this.orders.get(userId) ?? 0 }];
  }
  async recordCouponUsageAtomic(d: { couponId: string; userId: string; orderId: string; discountAmount: string }) {
    if (this.usage.some((u) => u.couponId === d.couponId && u.orderId === d.orderId)) return { recorded: false };
    this.usage.push(d);
    this.coupons.find((c) => c.id === d.couponId)!.usageCount += 1;
    return { recorded: true };
  }
}

const coupon = (over: Partial<Coupon>): Coupon => ({
  id: over.id ?? 'c1',
  code: over.code ?? 'FLAT100',
  type: over.type ?? 'fixed',
  category: over.category ?? 'standard',
  value: over.value ?? '100.00',
  minOrderAmount: over.minOrderAmount ?? null,
  maxDiscount: over.maxDiscount ?? null,
  usageLimit: over.usageLimit ?? null,
  usageCount: over.usageCount ?? 0,
  perUserLimit: over.perUserLimit ?? 1,
  startsAt: over.startsAt ?? null,
  expiresAt: over.expiresAt ?? null,
  isActive: over.isActive ?? true,
  deletedAt: over.deletedAt ?? null,
});

const day = 86_400_000;

describe('CouponEngineService — validation rules', () => {
  let repo: FakeRepo;
  let engine: CouponEngineService;

  beforeEach(() => {
    repo = new FakeRepo();
    engine = new CouponEngineService(repo as never, new DiscountCalculatorService());
  });

  it('₹1000 cart + FLAT100 → ₹100 discount, ₹900 payable (server-computed)', async () => {
    repo.coupons.push(coupon({}));
    const result = await engine.validateSimple('flat100', 1000, 'u1');
    expect(result.discount).toBe('100.00');
    const totals = calculateOrderTotals([{ price: 1000, quantity: 1, gstRate: 18 }], Number(result.discount), 0, false);
    expect(totals.total).toBe(900);
  });

  it('percentage coupon is capped by maxDiscount', async () => {
    repo.coupons.push(coupon({ code: 'WELCOME10', type: 'percentage', value: '10.00', maxDiscount: '200.00', minOrderAmount: '500.00' }));
    expect((await engine.validateSimple('WELCOME10', 1000, 'u1')).discount).toBe('100.00');
    expect((await engine.validateSimple('WELCOME10', 5000, 'u1')).discount).toBe('200.00');
  });

  it('a fixed discount never exceeds the subtotal', async () => {
    repo.coupons.push(coupon({ value: '100.00' }));
    expect((await engine.validateSimple('FLAT100', 60, 'u1')).discount).toBe('60.00');
  });

  it('minimum order not reached → readable 400', async () => {
    repo.coupons.push(coupon({ minOrderAmount: '999.00' }));
    await expect(engine.validateSimple('FLAT100', 500, 'u1')).rejects.toThrow('Add ₹499 more to use this coupon (minimum ₹999.00).');
  });

  it('expired, not-yet-active, inactive and archived coupons are all "not found"', async () => {
    repo.coupons.push(
      coupon({ id: 'a', code: 'EXPIRED', expiresAt: new Date(Date.now() - day) }),
      coupon({ id: 'b', code: 'SOON', startsAt: new Date(Date.now() + day) }),
      coupon({ id: 'c', code: 'OFF', isActive: false }),
      coupon({ id: 'd', code: 'GONE', deletedAt: new Date() }),
    );
    for (const code of ['EXPIRED', 'SOON', 'OFF', 'GONE', 'NEVER']) {
      await expect(engine.validateSimple(code, 1000, 'u1')).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('a coupon inside its window applies', async () => {
    repo.coupons.push(coupon({ startsAt: new Date(Date.now() - day), expiresAt: new Date(Date.now() + day) }));
    expect((await engine.validateSimple('FLAT100', 1000, 'u1')).couponId).toBe('c1');
  });

  it('global usage limit reached → 400', async () => {
    repo.coupons.push(coupon({ usageLimit: 3, usageCount: 3 }));
    await expect(engine.validateSimple('FLAT100', 1000, 'u1')).rejects.toThrow('This coupon has reached its usage limit.');
  });

  it('per-user limit: a customer who already used it is refused, another customer is not', async () => {
    repo.coupons.push(coupon({ perUserLimit: 1 }));
    await engine.recordUsage('c1', 'u1', 'order-1', '100.00');
    await expect(engine.validateSimple('FLAT100', 1000, 'u1')).rejects.toThrow('You have already used this coupon the maximum number of times allowed.');
    expect((await engine.validateSimple('FLAT100', 1000, 'u2')).discount).toBe('100.00');
  });

  it('first_order coupons are refused for customers with prior orders', async () => {
    repo.coupons.push(coupon({ code: 'FIRST', category: 'first_order' }));
    repo.orders.set('returning', 2);
    await expect(engine.validateSimple('FIRST', 1000, 'returning')).rejects.toThrow('first order only');
    expect((await engine.validateSimple('FIRST', 1000, 'newbie')).discount).toBe('100.00');
  });

  it('product/category restriction: nothing eligible in the cart → 400', async () => {
    repo.coupons.push(coupon({}));
    repo.applicability.set('c1', [{ entityType: 'product', entityId: 'p-diecast' }]);
    await expect(
      engine.validate('FLAT100', {
        subtotal: 1000,
        userId: 'u1',
        lineItems: [{ productId: 'p-other', variantId: 'v', categoryId: 'cat', brandId: null, price: 1000, quantity: 1 } as never],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recordUsage is atomic and idempotent per order (retried confirmation counts once)', async () => {
    repo.coupons.push(coupon({ usageLimit: 10 }));
    const first = await engine.recordUsage('c1', 'u1', 'order-1', '100.00');
    const again = await engine.recordUsage('c1', 'u1', 'order-1', '100.00');
    expect(first).toEqual({ recorded: true });
    expect(again).toEqual({ recorded: false });
    expect(repo.coupons[0]!.usageCount).toBe(1);
    expect(repo.usage).toHaveLength(1);
  });
});
