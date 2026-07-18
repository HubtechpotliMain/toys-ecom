import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, isNull, sql } from 'drizzle-orm';
import {
  banners,
  blogs,
  categories,
  contacts,
  createDatabase,
  faqs,
  heroSections,
  homepageCategoryItems,
  homepageSections,
  products,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CmsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listBanners() { return this.db.select().from(banners).where(and(isNull(banners.deletedAt), eq(banners.isActive, true))).orderBy(asc(banners.sortOrder)); }
  listAllBanners(q?: string) {
    const conds = [isNull(banners.deletedAt)];
    if (q) conds.push(ilike(banners.title, `%${q}%`));
    return this.db.select().from(banners).where(and(...conds)).orderBy(asc(banners.sortOrder));
  }
  createBanner(d: typeof banners.$inferInsert) { return this.db.insert(banners).values(d).returning(); }
  updateBanner(id: string, d: Partial<typeof banners.$inferInsert>) { return this.db.update(banners).set({ ...d, updatedAt: new Date() }).where(eq(banners.id, id)).returning(); }
  softDeleteBanner(id: string) {
    return this.db.update(banners).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(banners.id, id)).returning();
  }

  listHero() { return this.db.select().from(heroSections).where(and(isNull(heroSections.deletedAt), eq(heroSections.isActive, true))).orderBy(asc(heroSections.sortOrder)); }
  listAllHero() { return this.db.select().from(heroSections).where(isNull(heroSections.deletedAt)).orderBy(asc(heroSections.sortOrder)); }
  createHero(d: typeof heroSections.$inferInsert) { return this.db.insert(heroSections).values(d).returning(); }
  updateHero(id: string, d: Partial<typeof heroSections.$inferInsert>) { return this.db.update(heroSections).set({ ...d, updatedAt: new Date() }).where(eq(heroSections.id, id)).returning(); }

  listHomepage() { return this.db.select().from(homepageSections).where(and(isNull(homepageSections.deletedAt), eq(homepageSections.isActive, true))).orderBy(asc(homepageSections.sortOrder)); }
  listAllHomepage() { return this.db.select().from(homepageSections).where(isNull(homepageSections.deletedAt)).orderBy(asc(homepageSections.sortOrder)); }
  createHomepage(d: typeof homepageSections.$inferInsert) { return this.db.insert(homepageSections).values(d).returning(); }
  updateHomepage(id: string, d: Partial<typeof homepageSections.$inferInsert>) { return this.db.update(homepageSections).set({ ...d, updatedAt: new Date() }).where(eq(homepageSections.id, id)).returning(); }

  findHomepageSectionByType(type: string) {
    return this.db
      .select()
      .from(homepageSections)
      .where(and(eq(homepageSections.type, type), isNull(homepageSections.deletedAt)))
      .limit(1);
  }

  async listActiveCategoryIds(limit: number) {
    const rows = await this.db
      .select({ id: categories.id })
      .from(categories)
      .where(and(isNull(categories.deletedAt), eq(categories.isActive, true)))
      .orderBy(asc(categories.sortOrder), asc(categories.name))
      .limit(limit);
    return rows.map((r) => r.id);
  }

  listShopByCategoryItems(sectionId: string, limit: number) {
    return this.db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        image: categories.imageUrl,
        sortOrder: homepageCategoryItems.sortOrder,
        productCount: sql<number>`cast(count(${products.id}) as int)`,
      })
      .from(homepageCategoryItems)
      .innerJoin(categories, eq(categories.id, homepageCategoryItems.categoryId))
      .leftJoin(
        products,
        and(
          eq(products.categoryId, categories.id),
          isNull(products.deletedAt),
          eq(products.isActive, true),
          eq(products.status, 'published'),
        ),
      )
      .where(
        and(
          eq(homepageCategoryItems.sectionId, sectionId),
          isNull(categories.deletedAt),
          eq(categories.isActive, true),
        ),
      )
      .groupBy(
        categories.id,
        categories.name,
        categories.slug,
        categories.imageUrl,
        homepageCategoryItems.sortOrder,
      )
      .orderBy(asc(homepageCategoryItems.sortOrder))
      .limit(limit);
  }

  listAllCategoriesWithSelection(sectionId: string | null) {
    return this.db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        imageUrl: categories.imageUrl,
        productCount: sql<number>`cast(count(${products.id}) as int)`,
        selected: sql<boolean>`bool_or(${homepageCategoryItems.id} is not null)`,
        sortOrder: sql<number | null>`min(${homepageCategoryItems.sortOrder})`,
      })
      .from(categories)
      .leftJoin(
        homepageCategoryItems,
        sectionId
          ? and(
              eq(homepageCategoryItems.categoryId, categories.id),
              eq(homepageCategoryItems.sectionId, sectionId),
            )
          : sql`false`,
      )
      .leftJoin(
        products,
        and(
          eq(products.categoryId, categories.id),
          isNull(products.deletedAt),
          eq(products.isActive, true),
          eq(products.status, 'published'),
        ),
      )
      .where(and(isNull(categories.deletedAt), eq(categories.isActive, true)))
      .groupBy(categories.id, categories.name, categories.slug, categories.imageUrl)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  async replaceHomepageCategoryItems(sectionId: string, categoryIds: string[]) {
    await this.db.delete(homepageCategoryItems).where(eq(homepageCategoryItems.sectionId, sectionId));

    if (categoryIds.length === 0) return;

    await this.db.insert(homepageCategoryItems).values(
      categoryIds.map((categoryId, sortOrder) => ({
        sectionId,
        categoryId,
        sortOrder,
      })),
    );
  }

  listBlogs(publishedOnly = true) {
    const conds = [isNull(blogs.deletedAt)];
    if (publishedOnly) conds.push(eq(blogs.isPublished, true));
    return this.db.select().from(blogs).where(and(...conds)).orderBy(desc(blogs.publishedAt));
  }
  listAllBlogs(q?: string) {
    const conds = [isNull(blogs.deletedAt)];
    if (q) conds.push(ilike(blogs.title, `%${q}%`));
    return this.db.select().from(blogs).where(and(...conds)).orderBy(desc(blogs.createdAt));
  }
  findBlog(slug: string) { return this.db.select().from(blogs).where(and(eq(blogs.slug, slug), isNull(blogs.deletedAt))).limit(1); }
  createBlog(d: typeof blogs.$inferInsert) { return this.db.insert(blogs).values(d).returning(); }
  updateBlog(id: string, d: Partial<typeof blogs.$inferInsert>) { return this.db.update(blogs).set({ ...d, updatedAt: new Date() }).where(eq(blogs.id, id)).returning(); }
  softDeleteBlog(id: string) {
    return this.db.update(blogs).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(blogs.id, id)).returning();
  }

  listFaqs() { return this.db.select().from(faqs).where(and(isNull(faqs.deletedAt), eq(faqs.isActive, true))).orderBy(asc(faqs.sortOrder)); }
  createFaq(d: typeof faqs.$inferInsert) { return this.db.insert(faqs).values(d).returning(); }
  updateFaq(id: string, d: Partial<typeof faqs.$inferInsert>) { return this.db.update(faqs).set({ ...d, updatedAt: new Date() }).where(eq(faqs.id, id)).returning(); }

  createContact(d: typeof contacts.$inferInsert) { return this.db.insert(contacts).values(d).returning(); }
  listContacts() { return this.db.select().from(contacts).orderBy(desc(contacts.createdAt)); }
}
