import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { createDatabase, loyaltyPoints, loyaltyTransactions } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

const TIER_THRESHOLDS = {
  member: 0,
  gold: 500,
  platinum: 2000,
} as const;

@Injectable()
export class LoyaltyRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByUser(userId: string) {
    return this.db.select().from(loyaltyPoints).where(eq(loyaltyPoints.userId, userId)).limit(1);
  }

  createAccount(userId: string) {
    return this.db.insert(loyaltyPoints).values({ userId, balance: 0, lifetimeEarned: 0, tier: 'member' }).returning();
  }

  listTransactions(userId: string, limit: number, offset: number) {
    return this.db
      .select()
      .from(loyaltyTransactions)
      .where(eq(loyaltyTransactions.userId, userId))
      .orderBy(desc(loyaltyTransactions.createdAt))
      .limit(limit)
      .offset(offset);
  }

  addTransaction(data: typeof loyaltyTransactions.$inferInsert) {
    return this.db.insert(loyaltyTransactions).values(data).returning();
  }

  updatePoints(userId: string, balance: number, lifetimeEarned: number, tier: string) {
    return this.db
      .update(loyaltyPoints)
      .set({ balance, lifetimeEarned, tier, updatedAt: new Date() })
      .where(eq(loyaltyPoints.userId, userId))
      .returning();
  }

  static tierForLifetime(lifetimeEarned: number): string {
    if (lifetimeEarned >= TIER_THRESHOLDS.platinum) return 'platinum';
    if (lifetimeEarned >= TIER_THRESHOLDS.gold) return 'gold';
    return 'member';
  }
}
