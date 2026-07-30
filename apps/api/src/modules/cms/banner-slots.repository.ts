import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { bannerItems, bannerSlots, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class BannerSlotsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  listSlots(q?: string) {
    const conds = [isNull(bannerSlots.deletedAt)];
    if (q) conds.push(sql`${bannerSlots.name} ILIKE ${`%${q}%`}`);
    return this.db
      .select()
      .from(bannerSlots)
      .where(and(...conds))
      .orderBy(desc(bannerSlots.priority), asc(bannerSlots.sortOrder), asc(bannerSlots.name));
  }

  getSlot(id: string) {
    return this.db
      .select()
      .from(bannerSlots)
      .where(and(eq(bannerSlots.id, id), isNull(bannerSlots.deletedAt)))
      .limit(1);
  }

  createSlot(d: typeof bannerSlots.$inferInsert) {
    return this.db.insert(bannerSlots).values(d).returning();
  }

  updateSlot(id: string, d: Partial<typeof bannerSlots.$inferInsert>) {
    return this.db
      .update(bannerSlots)
      .set({ ...d, updatedAt: new Date() })
      .where(and(eq(bannerSlots.id, id), isNull(bannerSlots.deletedAt)))
      .returning();
  }

  softDeleteSlot(id: string) {
    return this.db
      .update(bannerSlots)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(bannerSlots.id, id))
      .returning();
  }

  listItemsForSlots(slotIds: string[]) {
    if (slotIds.length === 0) return Promise.resolve([]);
    return this.db
      .select()
      .from(bannerItems)
      .where(and(inArray(bannerItems.slotId, slotIds), isNull(bannerItems.deletedAt)))
      .orderBy(asc(bannerItems.sortOrder), asc(bannerItems.createdAt));
  }

  listItemsForSlot(slotId: string) {
    return this.db
      .select()
      .from(bannerItems)
      .where(and(eq(bannerItems.slotId, slotId), isNull(bannerItems.deletedAt)))
      .orderBy(asc(bannerItems.sortOrder), asc(bannerItems.createdAt));
  }

  getItem(id: string) {
    return this.db
      .select()
      .from(bannerItems)
      .where(and(eq(bannerItems.id, id), isNull(bannerItems.deletedAt)))
      .limit(1);
  }

  createItem(d: typeof bannerItems.$inferInsert) {
    return this.db.insert(bannerItems).values(d).returning();
  }

  createItems(rows: Array<typeof bannerItems.$inferInsert>) {
    if (rows.length === 0) return Promise.resolve([]);
    return this.db.insert(bannerItems).values(rows).returning();
  }

  updateItem(id: string, d: Partial<typeof bannerItems.$inferInsert>) {
    return this.db
      .update(bannerItems)
      .set({ ...d, updatedAt: new Date() })
      .where(and(eq(bannerItems.id, id), isNull(bannerItems.deletedAt)))
      .returning();
  }

  softDeleteItem(id: string) {
    return this.db
      .update(bannerItems)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(bannerItems.id, id))
      .returning();
  }

  softDeleteItemsForSlot(slotId: string) {
    return this.db
      .update(bannerItems)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(bannerItems.slotId, slotId), isNull(bannerItems.deletedAt)))
      .returning();
  }

  async reorderItems(slotId: string, itemIds: string[]) {
    await Promise.all(
      itemIds.map((id, index) =>
        this.db
          .update(bannerItems)
          .set({ sortOrder: index, updatedAt: new Date() })
          .where(and(eq(bannerItems.id, id), eq(bannerItems.slotId, slotId), isNull(bannerItems.deletedAt))),
      ),
    );
    return this.listItemsForSlot(slotId);
  }

  listActiveSlots() {
    return this.db
      .select()
      .from(bannerSlots)
      .where(and(isNull(bannerSlots.deletedAt), eq(bannerSlots.status, 'active')))
      .orderBy(desc(bannerSlots.priority), asc(bannerSlots.sortOrder));
  }

  incrementItemImpressions(id: string) {
    return this.db
      .update(bannerItems)
      .set({
        impressionCount: sql`${bannerItems.impressionCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(bannerItems.id, id))
      .returning();
  }

  incrementItemClicks(id: string) {
    return this.db
      .update(bannerItems)
      .set({
        clickCount: sql`${bannerItems.clickCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(bannerItems.id, id))
      .returning();
  }
}
