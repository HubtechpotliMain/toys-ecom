import { Inject, Injectable } from '@nestjs/common';
import {
  and, asc, eq, ilike, isNull, lte, gte, or, inArray,
  sql, desc,
} from 'drizzle-orm';
import {
  contentSections,
  contentSectionItems,
  discoveryDimensions,
  mediaAssets,
  createDatabase,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ContentSectionsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  async getMediaAsset(id: string) {
    const [row] = await this.db.select().from(mediaAssets).where(eq(mediaAssets.id, id));
    return row;
  }

  // ─── Sections ─────────────────────────────────────────────────────────────

  listSections(opts: { placement?: string; status?: string; q?: string } = {}) {
    const conditions = [isNull(contentSections.deletedAt)];
    if (opts.placement) conditions.push(eq(contentSections.placement, opts.placement));
    if (opts.status) conditions.push(eq(contentSections.status, opts.status));
    if (opts.q) conditions.push(ilike(contentSections.name, `%${opts.q}%`));
    return this.db
      .select()
      .from(contentSections)
      .where(and(...conditions))
      .orderBy(asc(contentSections.sortOrder), asc(contentSections.createdAt));
  }

  /** Active + published + within schedule, ordered by sortOrder */
  listPublicSections(placement: string) {
    const now = new Date();
    return this.db
      .select()
      .from(contentSections)
      .where(
        and(
          isNull(contentSections.deletedAt),
          eq(contentSections.placement, placement),
          eq(contentSections.status, 'published'),
          or(isNull(contentSections.startAt), lte(contentSections.startAt, now)),
          or(isNull(contentSections.endAt), gte(contentSections.endAt, now)),
        ),
      )
      .orderBy(asc(contentSections.sortOrder));
  }

  getSectionById(id: string) {
    return this.db
      .select()
      .from(contentSections)
      .where(and(eq(contentSections.id, id), isNull(contentSections.deletedAt)))
      .then((rows) => rows[0] ?? null);
  }

  getSectionBySlug(slug: string) {
    return this.db
      .select()
      .from(contentSections)
      .where(and(eq(contentSections.slug, slug), isNull(contentSections.deletedAt)))
      .then((rows) => rows[0] ?? null);
  }

  createSection(data: typeof contentSections.$inferInsert) {
    return this.db
      .insert(contentSections)
      .values(data)
      .returning()
      .then((rows) => rows[0]!);
  }

  updateSection(id: string, data: Partial<typeof contentSections.$inferInsert>) {
    return this.db
      .update(contentSections)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(contentSections.id, id), isNull(contentSections.deletedAt)))
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  softDeleteSection(id: string) {
    return this.db
      .update(contentSections)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(contentSections.id, id), isNull(contentSections.deletedAt)))
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  async reorderSections(ids: string[]) {
    for (let i = 0; i < ids.length; i++) {
      await this.db
        .update(contentSections)
        .set({ sortOrder: i, updatedAt: new Date() })
        .where(eq(contentSections.id, ids[i]!));
    }
  }

  // ─── Items ─────────────────────────────────────────────────────────────────

  listSectionItems(sectionId: string) {
    return this.db
      .select()
      .from(contentSectionItems)
      .where(eq(contentSectionItems.sectionId, sectionId))
      .orderBy(asc(contentSectionItems.sortOrder));
  }

  listActiveSectionItems(sectionId: string) {
    return this.db
      .select()
      .from(contentSectionItems)
      .where(
        and(
          eq(contentSectionItems.sectionId, sectionId),
          eq(contentSectionItems.isActive, true),
        ),
      )
      .orderBy(asc(contentSectionItems.sortOrder));
  }

  getItemById(itemId: string) {
    return this.db
      .select()
      .from(contentSectionItems)
      .where(eq(contentSectionItems.id, itemId))
      .then((rows) => rows[0] ?? null);
  }

  createItem(data: typeof contentSectionItems.$inferInsert) {
    return this.db
      .insert(contentSectionItems)
      .values(data)
      .returning()
      .then((rows) => rows[0]!);
  }

  updateItem(itemId: string, data: Partial<typeof contentSectionItems.$inferInsert>) {
    return this.db
      .update(contentSectionItems)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(contentSectionItems.id, itemId))
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  deleteItem(itemId: string) {
    return this.db
      .delete(contentSectionItems)
      .where(eq(contentSectionItems.id, itemId))
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  async reorderItems(sectionId: string, ids: string[]) {
    for (let i = 0; i < ids.length; i++) {
      await this.db
        .update(contentSectionItems)
        .set({ sortOrder: i, updatedAt: new Date() })
        .where(
          and(
            eq(contentSectionItems.id, ids[i]!),
            eq(contentSectionItems.sectionId, sectionId),
          ),
        );
    }
  }

  // ─── Age Groups (via discoveryDimensions type='age_group') ─────────────────

  // Age groups use type='age' to match the discovery URL scheme /explore/age/[slug]
  private readonly AGE_TYPE = 'age';

  listAgeGroups(onlyActive = false) {
    const conditions = [eq(discoveryDimensions.type, this.AGE_TYPE)];
    if (onlyActive) conditions.push(eq(discoveryDimensions.isActive, true));
    return this.db
      .select()
      .from(discoveryDimensions)
      .where(and(...conditions))
      .orderBy(asc(discoveryDimensions.sortOrder));
  }

  getAgeGroupBySlug(slug: string) {
    return this.db
      .select()
      .from(discoveryDimensions)
      .where(
        and(
          eq(discoveryDimensions.type, this.AGE_TYPE),
          eq(discoveryDimensions.slug, slug),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  getAgeGroupById(id: string) {
    return this.db
      .select()
      .from(discoveryDimensions)
      .where(
        and(
          eq(discoveryDimensions.type, this.AGE_TYPE),
          eq(discoveryDimensions.id, id),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  createAgeGroup(data: Omit<typeof discoveryDimensions.$inferInsert, 'type'>) {
    return this.db
      .insert(discoveryDimensions)
      .values({ ...data, type: this.AGE_TYPE })
      .returning()
      .then((rows) => rows[0]!);
  }

  updateAgeGroup(id: string, data: Partial<Omit<typeof discoveryDimensions.$inferInsert, 'type'>>) {
    return this.db
      .update(discoveryDimensions)
      .set({ ...data, updatedAt: new Date() })
      .where(
        and(
          eq(discoveryDimensions.id, id),
          eq(discoveryDimensions.type, this.AGE_TYPE),
        ),
      )
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  deleteAgeGroup(id: string) {
    return this.db
      .delete(discoveryDimensions)
      .where(
        and(
          eq(discoveryDimensions.id, id),
          eq(discoveryDimensions.type, this.AGE_TYPE),
        ),
      )
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  async reorderAgeGroups(ids: string[]) {
    for (let i = 0; i < ids.length; i++) {
      await this.db
        .update(discoveryDimensions)
        .set({ sortOrder: i, updatedAt: new Date() })
        .where(
          and(
            eq(discoveryDimensions.id, ids[i]!),
            eq(discoveryDimensions.type, this.AGE_TYPE),
          ),
        );
    }
  }
}
