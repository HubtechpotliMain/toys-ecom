import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { couponUsage, coupons, createDatabase, pricingHistory, productVariants, scheduledVariantPrices } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class PricingRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByCode(code: string) {
    const now = new Date();
    return this.db.select().from(coupons).where(and(eq(coupons.code, code.toUpperCase()), eq(coupons.isActive, true), isNull(coupons.deletedAt),
      or(sql`${coupons.startsAt} IS NULL`, lt(coupons.startsAt, now)), or(sql`${coupons.expiresAt} IS NULL`, gt(coupons.expiresAt, now)))).limit(1);
  }
  list() { return this.db.select().from(coupons).where(isNull(coupons.deletedAt)); }
  listActive(limit = 5) {
    const now = new Date();
    return this.db
      .select({
        code: coupons.code,
        description: coupons.description,
        type: coupons.type,
        value: coupons.value,
        minOrderAmount: coupons.minOrderAmount,
        maxDiscount: coupons.maxDiscount,
        expiresAt: coupons.expiresAt,
        perUserLimit: coupons.perUserLimit,
        usageLimit: coupons.usageLimit,
        usageCount: coupons.usageCount,
      })
      .from(coupons)
      .where(and(
        eq(coupons.isActive, true),
        isNull(coupons.deletedAt),
        or(sql`${coupons.startsAt} IS NULL`, lt(coupons.startsAt, now)),
        or(sql`${coupons.expiresAt} IS NULL`, gt(coupons.expiresAt, now)),
      ))
      .limit(limit);
  }
  create(d: typeof coupons.$inferInsert) { return this.db.insert(coupons).values(d).returning(); }
  update(id: string, d: Partial<typeof coupons.$inferInsert>) { return this.db.update(coupons).set({ ...d, updatedAt: new Date() }).where(eq(coupons.id, id)).returning(); }
  softDelete(id: string) {
    return this.db.update(coupons).set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() }).where(eq(coupons.id, id)).returning();
  }
  incrementUsage(id: string) { return this.db.update(coupons).set({ usageCount: sql`${coupons.usageCount} + 1` }).where(eq(coupons.id, id)); }
  countUserUsage(couponId: string, userId: string) { return this.db.select({ count: sql<number>`count(*)` }).from(couponUsage).where(and(eq(couponUsage.couponId, couponId), eq(couponUsage.userId, userId))); }
  recordUsage(d: typeof couponUsage.$inferInsert) { return this.db.insert(couponUsage).values(d); }
  /**
   * Ledger row + counter increment in one transaction, idempotent per
   * (coupon, order) via uq_coupon_usage_coupon_order (migration 0074). Both
   * confirmation paths (online capture + COD) call this; a retried
   * confirmation records nothing twice.
   */
  recordUsageForOrder(d: { couponId: string; userId: string; orderId: string; discountAmount: string }) {
    return this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(couponUsage)
        .values(d)
        .onConflictDoNothing({
          target: [couponUsage.couponId, couponUsage.orderId],
          where: sql`${couponUsage.orderId} IS NOT NULL`,
        })
        .returning({ id: couponUsage.id });
      if (!inserted.length) return { recorded: false };
      await tx.update(coupons).set({ usageCount: sql`${coupons.usageCount} + 1`, updatedAt: new Date() }).where(eq(coupons.id, d.couponId));
      return { recorded: true };
    });
  }

  listActiveScheduledVariantPrices(variantIds: string[], at = new Date()) {
    if (!variantIds.length) return Promise.resolve([]);
    return this.db
      .select({
        id: scheduledVariantPrices.id,
        variantId: scheduledVariantPrices.variantId,
        price: scheduledVariantPrices.price,
        compareAtPrice: scheduledVariantPrices.compareAtPrice,
        startsAt: scheduledVariantPrices.startsAt,
        endsAt: scheduledVariantPrices.endsAt,
        priority: scheduledVariantPrices.priority,
      })
      .from(scheduledVariantPrices)
      .where(and(
        inArray(scheduledVariantPrices.variantId, variantIds),
        isNull(scheduledVariantPrices.deletedAt),
        lt(scheduledVariantPrices.startsAt, at),
        or(isNull(scheduledVariantPrices.endsAt), gt(scheduledVariantPrices.endsAt, at)),
      ))
      .orderBy(asc(scheduledVariantPrices.variantId), asc(scheduledVariantPrices.priority), desc(scheduledVariantPrices.startsAt));
  }

  updateVariantPricing(variantId: string, patch: Partial<typeof productVariants.$inferInsert>) {
    return this.db.update(productVariants).set({ ...patch, updatedAt: new Date() }).where(eq(productVariants.id, variantId)).returning();
  }

  insertHistory(input: typeof pricingHistory.$inferInsert) {
    return this.db.insert(pricingHistory).values(input).returning();
  }

  createScheduledPrice(input: typeof scheduledVariantPrices.$inferInsert) {
    return this.db.insert(scheduledVariantPrices).values(input).returning();
  }

  listScheduledPricesForVariant(variantId: string) {
    return this.db
      .select()
      .from(scheduledVariantPrices)
      .where(and(eq(scheduledVariantPrices.variantId, variantId), isNull(scheduledVariantPrices.deletedAt)))
      .orderBy(desc(scheduledVariantPrices.startsAt));
  }
}
