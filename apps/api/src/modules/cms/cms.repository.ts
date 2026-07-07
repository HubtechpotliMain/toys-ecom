import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { banners, blogs, contacts, createDatabase, faqs, heroSections, homepageSections } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CmsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listBanners() { return this.db.select().from(banners).where(and(isNull(banners.deletedAt), eq(banners.isActive, true))).orderBy(asc(banners.sortOrder)); }
  createBanner(d: typeof banners.$inferInsert) { return this.db.insert(banners).values(d).returning(); }
  updateBanner(id: string, d: Partial<typeof banners.$inferInsert>) { return this.db.update(banners).set({ ...d, updatedAt: new Date() }).where(eq(banners.id, id)).returning(); }

  listHero() { return this.db.select().from(heroSections).where(and(isNull(heroSections.deletedAt), eq(heroSections.isActive, true))).orderBy(asc(heroSections.sortOrder)); }
  createHero(d: typeof heroSections.$inferInsert) { return this.db.insert(heroSections).values(d).returning(); }
  updateHero(id: string, d: Partial<typeof heroSections.$inferInsert>) { return this.db.update(heroSections).set({ ...d, updatedAt: new Date() }).where(eq(heroSections.id, id)).returning(); }

  listHomepage() { return this.db.select().from(homepageSections).where(and(isNull(homepageSections.deletedAt), eq(homepageSections.isActive, true))).orderBy(asc(homepageSections.sortOrder)); }
  createHomepage(d: typeof homepageSections.$inferInsert) { return this.db.insert(homepageSections).values(d).returning(); }
  updateHomepage(id: string, d: Partial<typeof homepageSections.$inferInsert>) { return this.db.update(homepageSections).set({ ...d, updatedAt: new Date() }).where(eq(homepageSections.id, id)).returning(); }

  listBlogs(publishedOnly = true) {
    const conds = [isNull(blogs.deletedAt)];
    if (publishedOnly) conds.push(eq(blogs.isPublished, true));
    return this.db.select().from(blogs).where(and(...conds)).orderBy(desc(blogs.publishedAt));
  }
  findBlog(slug: string) { return this.db.select().from(blogs).where(and(eq(blogs.slug, slug), isNull(blogs.deletedAt))).limit(1); }
  createBlog(d: typeof blogs.$inferInsert) { return this.db.insert(blogs).values(d).returning(); }
  updateBlog(id: string, d: Partial<typeof blogs.$inferInsert>) { return this.db.update(blogs).set({ ...d, updatedAt: new Date() }).where(eq(blogs.id, id)).returning(); }

  listFaqs() { return this.db.select().from(faqs).where(and(isNull(faqs.deletedAt), eq(faqs.isActive, true))).orderBy(asc(faqs.sortOrder)); }
  createFaq(d: typeof faqs.$inferInsert) { return this.db.insert(faqs).values(d).returning(); }
  updateFaq(id: string, d: Partial<typeof faqs.$inferInsert>) { return this.db.update(faqs).set({ ...d, updatedAt: new Date() }).where(eq(faqs.id, id)).returning(); }

  createContact(d: typeof contacts.$inferInsert) { return this.db.insert(contacts).values(d).returning(); }
  listContacts() { return this.db.select().from(contacts).orderBy(desc(contacts.createdAt)); }
}
