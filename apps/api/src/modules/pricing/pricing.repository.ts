import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { couponUsage, coupons, createDatabase } from '@repo/db';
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
  create(d: typeof coupons.$inferInsert) { return this.db.insert(coupons).values(d).returning(); }
  update(id: string, d: Partial<typeof coupons.$inferInsert>) { return this.db.update(coupons).set({ ...d, updatedAt: new Date() }).where(eq(coupons.id, id)).returning(); }
  incrementUsage(id: string) { return this.db.update(coupons).set({ usageCount: sql`${coupons.usageCount} + 1` }).where(eq(coupons.id, id)); }
  countUserUsage(couponId: string, userId: string) { return this.db.select({ count: sql<number>`count(*)` }).from(couponUsage).where(and(eq(couponUsage.couponId, couponId), eq(couponUsage.userId, userId))); }
  recordUsage(d: typeof couponUsage.$inferInsert) { return this.db.insert(couponUsage).values(d); }
}
