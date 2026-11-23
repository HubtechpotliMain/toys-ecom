import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { addresses, createDatabase, customerPreferences, roles, users, userNotifications } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { storedPhoneDigitForms } from '../auth/helpers/phone-normalizer';

@Injectable()
export class UsersRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findById(id: string) {
    return this.db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  }

  /**
   * Live accounts whose stored phone is this number in any spelling.
   *
   * The exact E.164 match uses the unique index and is what every account
   * written since normalisation looks like, so it answers almost every call.
   * Only when it misses does this scan for legacy spellings (`9876543210`,
   * `09876543210`, `+91 98765 43210`), oldest account first — otherwise an OTP
   * login as `+919876543210` would create a second account for a customer
   * already stored as `9876543210`.
   */
  async findLiveUsersByPhone(e164: string) {
    const exact = await this.db
      .select()
      .from(users)
      .where(and(eq(users.phone, e164), isNull(users.deletedAt)))
      .limit(1);
    if (exact.length) return exact;
    return this.db
      .select()
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          isNotNull(users.phone),
          inArray(sql`regexp_replace(${users.phone}, '[^0-9]', '', 'g')`, storedPhoneDigitForms(e164)),
        ),
      )
      .orderBy(asc(users.createdAt));
  }

  findRole(id: string) {
    return this.db.select().from(roles).where(eq(roles.id, id)).limit(1);
  }

  /** Shared by the row query and the count, so the two can never disagree. */
  private customerConditions(q?: string) {
    const conditions = [isNull(users.deletedAt)];
    if (q) {
      const like = `%${q}%`;
      conditions.push(
        or(
          ilike(users.email, like),
          ilike(users.firstName, like),
          ilike(users.lastName, like),
          ilike(users.phone, like),
        )!,
      );
    }
    return conditions;
  }

  /**
   * Total customers matching the filter.
   *
   * Needed because the admin table paginates server-side now. Without a real
   * total it could only page within whatever slice it had been handed, so rows
   * past the fetch limit were unreachable.
   */
  async countCustomers(q?: string) {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(and(...this.customerConditions(q)));
    return row?.count ?? 0;
  }

  listCustomers(opts: { q?: string; limit?: number; offset?: number } = {}) {
    const limit = Math.min(opts.limit ?? 50, 100);
    const offset = opts.offset ?? 0;
    const conditions = this.customerConditions(opts.q);
    return this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
        createdAt: users.createdAt,
        orderCount: sql<number>`(
          SELECT count(*)::int FROM orders o WHERE o.user_id = ${users.id}
        )`,
        totalSpent: sql<string>`(
          SELECT coalesce(sum(o.total_amount), 0)::text FROM orders o WHERE o.user_id = ${users.id}
        )`,
      })
      .from(users)
      .where(and(...conditions))
      .orderBy(desc(users.createdAt))
      .limit(limit)
      .offset(offset);
  }

  updateProfile(id: string, data: Partial<typeof users.$inferInsert>) {
    return this.db.update(users).set({ ...data, updatedAt: new Date() }).where(eq(users.id, id)).returning();
  }

  listAddresses(userId: string) {
    return this.db.select().from(addresses).where(and(eq(addresses.userId, userId), isNull(addresses.deletedAt)));
  }

  createAddress(data: typeof addresses.$inferInsert) {
    return this.db.insert(addresses).values(data).returning();
  }

  updateAddress(id: string, userId: string, data: Partial<typeof addresses.$inferInsert>) {
    return this.db.update(addresses).set({ ...data, updatedAt: new Date() }).where(and(eq(addresses.id, id), eq(addresses.userId, userId))).returning();
  }

  deleteAddress(id: string, userId: string) {
    return this.db.update(addresses).set({ deletedAt: new Date() }).where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
  }

  clearDefaultAddresses(userId: string) {
    return this.db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId));
  }

  findPreferences(userId: string) {
    return this.db.select().from(customerPreferences).where(eq(customerPreferences.userId, userId)).limit(1);
  }

  createPreferences(data: typeof customerPreferences.$inferInsert) {
    return this.db.insert(customerPreferences).values(data).returning();
  }

  updatePreferences(userId: string, data: Partial<typeof customerPreferences.$inferInsert>) {
    return this.db.update(customerPreferences).set({ ...data, updatedAt: new Date() }).where(eq(customerPreferences.userId, userId)).returning();
  }

  countUnreadNotifications(userId: string) {
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(userNotifications)
      .where(and(eq(userNotifications.userId, userId), eq(userNotifications.isRead, false)));
  }

  recentNotifications(userId: string, limit: number) {
    return this.db
      .select()
      .from(userNotifications)
      .where(eq(userNotifications.userId, userId))
      .orderBy(desc(userNotifications.createdAt))
      .limit(limit);
  }
}
