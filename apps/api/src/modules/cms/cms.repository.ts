import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import {
  announcementItems,
  banners,
  blogs,
  brands,
  categories,
  cmsContentEvents,
  cmsMenus,
  cmsMenuItems,
  cmsPageTranslations,
  cmsPreviewTokens,
  cmsPublishEvents,
  cmsTemplates,
  cmsWidgets,
  contacts,
  createDatabase,
  faqs,
  heroSections,
  homepageCategoryItems,
  homepageBrandItems,
  homepageAdventureItems,
  homepageSections,
  collections,
  newsletterSubscribers,
  pages,
  pageVersions,
  policies,
  products,
  subcategories,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CmsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  // ─── Announcement Items ────────────────────────────────────────────────────

  // Deterministic order: two rows can share a sort_order (a row created while
  // another admin's list was stale), and Postgres returns ties in arbitrary
  // order — the storefront and the admin list could then disagree.
  private static readonly ANNOUNCEMENT_ORDER = [
    asc(announcementItems.sortOrder),
    asc(announcementItems.createdAt),
    asc(announcementItems.id),
  ];

  listActiveAnnouncementItems() {
    return this.db.select().from(announcementItems)
      .where(and(isNull(announcementItems.deletedAt), eq(announcementItems.isActive, true)))
      .orderBy(...CmsRepository.ANNOUNCEMENT_ORDER);
  }

  listAllAnnouncementItems() {
    return this.db.select().from(announcementItems)
      .where(isNull(announcementItems.deletedAt))
      .orderBy(...CmsRepository.ANNOUNCEMENT_ORDER);
  }

  createAnnouncementItem(d: typeof announcementItems.$inferInsert) {
    return this.db.insert(announcementItems).values(d).returning();
  }

  /** Next free position: one past the highest live sort_order (0 when empty). */
  async nextAnnouncementSortOrder(): Promise<number> {
    const [row] = await this.db
      .select({ max: sql<number | null>`max(${announcementItems.sortOrder})` })
      .from(announcementItems)
      .where(isNull(announcementItems.deletedAt));
    return row?.max == null ? 0 : Number(row.max) + 1;
  }

  /** Live rows only: an update/delete must never resurrect or edit a soft-deleted row. */
  updateAnnouncementItem(id: string, d: Partial<typeof announcementItems.$inferInsert>) {
    return this.db.update(announcementItems)
      .set({ ...d, updatedAt: new Date() })
      .where(and(eq(announcementItems.id, id), isNull(announcementItems.deletedAt)))
      .returning();
  }

  softDeleteAnnouncementItem(id: string) {
    return this.db.update(announcementItems)
      .set({ deletedAt: new Date(), updatedAt: new Date(), isActive: false })
      .where(and(eq(announcementItems.id, id), isNull(announcementItems.deletedAt)))
      .returning();
  }

  /**
   * Rewrites sort_order for the given ids as one atomic statement: position =
   * index in `orderedIds`. Previously this was N concurrent UPDATEs outside a
   * transaction, so two overlapping drags could interleave into a 0,0,1,1…
   * order. Rows not in the list keep their sort_order and are pushed after
   * the reordered block by the service's compaction step. Returns the number
   * of live rows actually updated so the caller can detect stale/unknown ids.
   */
  async reorderAnnouncementItems(orderedIds: string[]): Promise<number> {
    if (orderedIds.length === 0) return 0;
    const values = sql.join(
      orderedIds.map((id, i) => sql`(${id}::uuid, ${i}::int)`),
      sql`, `,
    );
    const result = await this.db.execute(sql`
      UPDATE ${announcementItems} AS a
      SET sort_order = v.position, updated_at = now()
      FROM (VALUES ${values}) AS v(id, position)
      WHERE a.id = v.id AND a.deleted_at IS NULL
    `);
    return Number((result as unknown as { count?: number }).count ?? 0);
  }

  // ─── Banners (legacy) ─────────────────────────────────────────────────────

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
    return this.db.select().from(homepageSections)
      .where(and(eq(homepageSections.type, type), isNull(homepageSections.deletedAt))).limit(1);
  }

  async listActiveCategoryIds(limit: number) {
    const rows = await this.db.select({ id: categories.id }).from(categories)
      .where(and(isNull(categories.deletedAt), eq(categories.isActive, true)))
      .orderBy(asc(categories.sortOrder), asc(categories.name)).limit(limit);
    return rows.map((r) => r.id);
  }

  listShopByCategoryItems(sectionId: string, limit: number) {
    return this.db.select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      image: categories.imageUrl,
      sortOrder: homepageCategoryItems.sortOrder,
      productCount: sql<number>`cast(count(${products.id}) as int)`,
    })
      .from(homepageCategoryItems)
      .innerJoin(categories, eq(categories.id, homepageCategoryItems.categoryId))
      .leftJoin(products, and(
        eq(products.categoryId, categories.id),
        isNull(products.deletedAt),
        eq(products.isActive, true),
        eq(products.status, 'published'),
      ))
      .where(and(
        eq(homepageCategoryItems.sectionId, sectionId),
        isNull(categories.deletedAt),
        eq(categories.isActive, true),
      ))
      .groupBy(categories.id, categories.name, categories.slug, categories.imageUrl, homepageCategoryItems.sortOrder)
      .orderBy(asc(homepageCategoryItems.sortOrder))
      .limit(limit);
  }

  listAllCategoriesWithSelection(sectionId: string | null) {
    return this.db.select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      imageUrl: categories.imageUrl,
      productCount: sql<number>`cast(count(${products.id}) as int)`,
      selected: sql<boolean>`bool_or(${homepageCategoryItems.id} is not null)`,
      sortOrder: sql<number | null>`min(${homepageCategoryItems.sortOrder})`,
    })
      .from(categories)
      .leftJoin(homepageCategoryItems, sectionId
        ? and(eq(homepageCategoryItems.categoryId, categories.id), eq(homepageCategoryItems.sectionId, sectionId))
        : sql`false`)
      .leftJoin(products, and(
        eq(products.categoryId, categories.id),
        isNull(products.deletedAt),
        eq(products.isActive, true),
        eq(products.status, 'published'),
      ))
      .where(and(isNull(categories.deletedAt), eq(categories.isActive, true)))
      .groupBy(categories.id, categories.name, categories.slug, categories.imageUrl)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  async replaceHomepageCategoryItems(sectionId: string, categoryIds: string[]) {
    await this.db.delete(homepageCategoryItems).where(eq(homepageCategoryItems.sectionId, sectionId));
    if (categoryIds.length === 0) return;
    await this.db.insert(homepageCategoryItems).values(
      categoryIds.map((categoryId, sortOrder) => ({ sectionId, categoryId, sortOrder })),
    );
  }

  listHeaderCategoryItems(sectionId: string) {
    return this.db.select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      sortOrder: homepageCategoryItems.sortOrder,
    })
      .from(homepageCategoryItems)
      .innerJoin(categories, eq(categories.id, homepageCategoryItems.categoryId))
      .where(and(
        eq(homepageCategoryItems.sectionId, sectionId),
        isNull(categories.deletedAt),
        eq(categories.isActive, true),
      ))
      .orderBy(asc(homepageCategoryItems.sortOrder))
      .limit(10);
  }

  listActiveCategoryIdsByIds(categoryIds: string[]) {
    if (categoryIds.length === 0) return Promise.resolve([]);
    return this.db.select({ id: categories.id }).from(categories).where(and(
      inArray(categories.id, categoryIds),
      isNull(categories.deletedAt),
      eq(categories.isActive, true),
    ));
  }

  listHeaderCategorySubcategories(categoryIds: string[]) {
    if (categoryIds.length === 0) return Promise.resolve([]);
    return this.db.select({
      id: subcategories.id,
      categoryId: subcategories.categoryId,
      name: subcategories.name,
      slug: subcategories.slug,
      imageUrl: subcategories.imageUrl,
    })
      .from(subcategories)
      .where(and(
        inArray(subcategories.categoryId, categoryIds),
        isNull(subcategories.deletedAt),
        eq(subcategories.isActive, true),
      ))
      .orderBy(asc(subcategories.sortOrder), asc(subcategories.name));
  }

  listTrustedBrandItems(sectionId: string) {
    return this.db
      .select({
        id: brands.id,
        name: brands.name,
        slug: brands.slug,
        logoUrl: brands.logoUrl,
        logoDarkUrl: brands.logoDarkUrl,
        logoLightUrl: brands.logoLightUrl,
        brandColor: brands.brandColor,
        categoryBadge: brands.categoryBadge,
        isOfficialPartner: brands.isOfficialPartner,
        description: brands.description,
        row: homepageBrandItems.row,
        sortOrder: homepageBrandItems.sortOrder,
      })
      .from(homepageBrandItems)
      .innerJoin(brands, eq(brands.id, homepageBrandItems.brandId))
      .where(
        and(
          eq(homepageBrandItems.sectionId, sectionId),
          eq(homepageBrandItems.isActive, true),
          isNull(brands.deletedAt),
          eq(brands.isActive, true),
        ),
      )
      .orderBy(asc(homepageBrandItems.row), asc(homepageBrandItems.sortOrder));
  }

  listAllBrandsWithTrustedSelection(sectionId: string | null) {
    return this.db
      .select({
        id: brands.id,
        name: brands.name,
        slug: brands.slug,
        logoUrl: brands.logoUrl,
        categoryBadge: brands.categoryBadge,
        isOfficialPartner: brands.isOfficialPartner,
        showOnHomepage: brands.showOnHomepage,
        selectedRow: sql<number | null>`min(${homepageBrandItems.row})`,
        sortOrder: sql<number | null>`min(${homepageBrandItems.sortOrder})`,
      })
      .from(brands)
      .leftJoin(
        homepageBrandItems,
        sectionId
          ? and(
              eq(homepageBrandItems.brandId, brands.id),
              eq(homepageBrandItems.sectionId, sectionId),
            )
          : sql`false`,
      )
      .where(and(isNull(brands.deletedAt), eq(brands.isActive, true)))
      .groupBy(
        brands.id,
        brands.name,
        brands.slug,
        brands.logoUrl,
        brands.categoryBadge,
        brands.isOfficialPartner,
        brands.showOnHomepage,
      )
      .orderBy(asc(brands.sortOrder), asc(brands.name));
  }

  async replaceHomepageBrandItems(
    sectionId: string,
    rows: Array<{ brandId: string; row: number; sortOrder: number }>,
  ) {
    await this.db.delete(homepageBrandItems).where(eq(homepageBrandItems.sectionId, sectionId));
    if (rows.length === 0) return;
    await this.db.insert(homepageBrandItems).values(
      rows.map((r) => ({
        sectionId,
        brandId: r.brandId,
        row: r.row,
        sortOrder: r.sortOrder,
        isActive: true,
      })),
    );
  }

  listAdventureItems(sectionId: string) {
    return this.db
      .select({
        id: homepageAdventureItems.id,
        desktopImageUrl: homepageAdventureItems.desktopImageUrl,
        mobileImageUrl: homepageAdventureItems.mobileImageUrl,
        title: homepageAdventureItems.title,
        subtitle: homepageAdventureItems.subtitle,
        badge: homepageAdventureItems.badge,
        ctaLabel: homepageAdventureItems.ctaLabel,
        href: homepageAdventureItems.href,
        collectionId: homepageAdventureItems.collectionId,
        collectionSlug: collections.slug,
        sortOrder: homepageAdventureItems.sortOrder,
        isActive: homepageAdventureItems.isActive,
        startsAt: homepageAdventureItems.startsAt,
        endsAt: homepageAdventureItems.endsAt,
        overlayOpacity: homepageAdventureItems.overlayOpacity,
        textPosition: homepageAdventureItems.textPosition,
        accentColor: homepageAdventureItems.accentColor,
      })
      .from(homepageAdventureItems)
      .leftJoin(collections, eq(collections.id, homepageAdventureItems.collectionId))
      .where(eq(homepageAdventureItems.sectionId, sectionId))
      .orderBy(asc(homepageAdventureItems.sortOrder));
  }

  async replaceAdventureItems(
    sectionId: string,
    rows: Array<{
      desktopImageUrl?: string | null;
      mobileImageUrl?: string | null;
      title: string;
      subtitle?: string | null;
      badge?: string | null;
      ctaLabel: string;
      href?: string | null;
      collectionId?: string | null;
      sortOrder: number;
      isActive: boolean;
      startsAt?: Date | null;
      endsAt?: Date | null;
      overlayOpacity: number;
      textPosition: string;
      accentColor?: string | null;
    }>,
  ) {
    await this.db.delete(homepageAdventureItems).where(eq(homepageAdventureItems.sectionId, sectionId));
    if (rows.length === 0) return;
    await this.db.insert(homepageAdventureItems).values(
      rows.map((r) => ({
        sectionId,
        desktopImageUrl: r.desktopImageUrl ?? null,
        mobileImageUrl: r.mobileImageUrl ?? null,
        title: r.title,
        subtitle: r.subtitle ?? null,
        badge: r.badge ?? null,
        ctaLabel: r.ctaLabel ?? '',
        href: r.href ?? null,
        collectionId: r.collectionId ?? null,
        sortOrder: r.sortOrder,
        isActive: r.isActive,
        startsAt: r.startsAt ?? null,
        endsAt: r.endsAt ?? null,
        overlayOpacity: r.overlayOpacity,
        textPosition: r.textPosition,
        accentColor: r.accentColor ?? null,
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
  findPublishedBlog(slug: string) {
    return this.db.select().from(blogs).where(and(
      eq(blogs.slug, slug),
      eq(blogs.isPublished, true),
      isNull(blogs.deletedAt),
    )).limit(1);
  }
  findBlogById(id: string) { return this.db.select().from(blogs).where(and(eq(blogs.id, id), isNull(blogs.deletedAt))).limit(1); }
  createBlog(d: typeof blogs.$inferInsert) { return this.db.insert(blogs).values(d).returning(); }
  updateBlog(id: string, d: Partial<typeof blogs.$inferInsert>) { return this.db.update(blogs).set({ ...d, updatedAt: new Date() }).where(eq(blogs.id, id)).returning(); }
  softDeleteBlog(id: string) {
    return this.db.update(blogs).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(blogs.id, id)).returning();
  }

  listFaqs() { return this.db.select().from(faqs).where(and(isNull(faqs.deletedAt), eq(faqs.isActive, true))).orderBy(asc(faqs.sortOrder)); }
  listAllFaqs(q?: string) {
    const conds = [isNull(faqs.deletedAt)];
    if (q) conds.push(or(ilike(faqs.question, `%${q}%`), ilike(faqs.answer, `%${q}%`))!);
    return this.db.select().from(faqs).where(and(...conds)).orderBy(asc(faqs.sortOrder));
  }
  findFaqById(id: string) {
    return this.db.select().from(faqs).where(and(eq(faqs.id, id), isNull(faqs.deletedAt))).limit(1);
  }
  createFaq(d: typeof faqs.$inferInsert) { return this.db.insert(faqs).values(d).returning(); }
  updateFaq(id: string, d: Partial<typeof faqs.$inferInsert>) { return this.db.update(faqs).set({ ...d, updatedAt: new Date() }).where(eq(faqs.id, id)).returning(); }
  softDeleteFaq(id: string) {
    return this.db.update(faqs).set({ deletedAt: new Date(), updatedAt: new Date(), isActive: false }).where(eq(faqs.id, id)).returning();
  }

  // ─── Policies ──────────────────────────────────────────────────────────────

  listPolicies(opts: { q?: string; type?: string } = {}) {
    const conds = [isNull(policies.deletedAt)];
    if (opts.q) conds.push(or(ilike(policies.title, `%${opts.q}%`), ilike(policies.slug, `%${opts.q}%`))!);
    if (opts.type) conds.push(eq(policies.type, opts.type));
    return this.db.select().from(policies).where(and(...conds)).orderBy(desc(policies.updatedAt));
  }

  listActivePolicies() {
    return this.db.select({
      id: policies.id,
      type: policies.type,
      title: policies.title,
      slug: policies.slug,
      version: policies.version,
      effectiveAt: policies.effectiveAt,
      updatedAt: policies.updatedAt,
    }).from(policies).where(and(
      isNull(policies.deletedAt),
      eq(policies.isActive, true),
    )).orderBy(asc(policies.type), asc(policies.title));
  }

  findPolicyById(id: string) {
    return this.db.select().from(policies).where(and(eq(policies.id, id), isNull(policies.deletedAt))).limit(1);
  }

  findPolicyBySlug(slug: string) {
    return this.db.select().from(policies)
      .where(and(eq(policies.slug, slug), isNull(policies.deletedAt), eq(policies.isActive, true))).limit(1);
  }

  createPolicy(d: typeof policies.$inferInsert) { return this.db.insert(policies).values(d).returning(); }
  updatePolicy(id: string, d: Partial<typeof policies.$inferInsert>) {
    return this.db.update(policies).set({ ...d, updatedAt: new Date() }).where(eq(policies.id, id)).returning();
  }
  softDeletePolicy(id: string) {
    return this.db.update(policies).set({ deletedAt: new Date(), updatedAt: new Date(), isActive: false }).where(eq(policies.id, id)).returning();
  }

  createContact(d: typeof contacts.$inferInsert) { return this.db.insert(contacts).values(d).returning(); }
  listContacts() { return this.db.select().from(contacts).orderBy(desc(contacts.createdAt)); }

  // ─── Pages (Phase 14.1) ────────────────────────────────────────────────────

  listPages(opts: { q?: string; pageType?: string; status?: string; limit?: number; offset?: number } = {}) {
    const conditions = [isNull(pages.deletedAt)];
    if (opts.q) conditions.push(or(ilike(pages.title, `%${opts.q}%`), ilike(pages.slug, `%${opts.q}%`))!);
    if (opts.pageType) conditions.push(eq(pages.pageType, opts.pageType));
    if (opts.status) conditions.push(eq(pages.status, opts.status));
    return this.db.select().from(pages).where(and(...conditions)).orderBy(desc(pages.updatedAt))
      .limit(opts.limit ?? 50).offset(opts.offset ?? 0);
  }

  findPageById(id: string) {
    return this.db.select().from(pages).where(and(eq(pages.id, id), isNull(pages.deletedAt))).limit(1);
  }

  findPageBySlug(slug: string) {
    return this.db.select().from(pages).where(and(eq(pages.slug, slug), isNull(pages.deletedAt))).limit(1);
  }

  findPublishedPageBySlug(slug: string) {
    return this.db.select().from(pages).where(and(
      eq(pages.slug, slug),
      eq(pages.isPublished, true),
      eq(pages.status, 'published'),
      isNull(pages.deletedAt),
    )).limit(1);
  }

  createPage(d: typeof pages.$inferInsert) { return this.db.insert(pages).values(d).returning(); }
  updatePage(id: string, d: Partial<typeof pages.$inferInsert>) {
    return this.db.update(pages).set({ ...d, updatedAt: new Date() }).where(eq(pages.id, id)).returning();
  }
  softDeletePage(id: string, deletedBy?: string) {
    return this.db.update(pages).set({
      deletedAt: new Date(), updatedAt: new Date(), updatedBy: deletedBy,
      isPublished: false, status: 'archived',
    }).where(eq(pages.id, id)).returning();
  }

  createPageVersion(d: typeof pageVersions.$inferInsert) { return this.db.insert(pageVersions).values(d).returning(); }
  listPageVersions(pageId: string) {
    return this.db.select().from(pageVersions).where(eq(pageVersions.pageId, pageId)).orderBy(desc(pageVersions.version));
  }
  findPageVersion(pageId: string, version: number) {
    return this.db.select().from(pageVersions)
      .where(and(eq(pageVersions.pageId, pageId), eq(pageVersions.version, version))).limit(1);
  }

  insertPublishEvent(d: typeof cmsPublishEvents.$inferInsert) {
    return this.db.insert(cmsPublishEvents).values(d).returning();
  }

  /**
   * Apply a page status change and its audit event in one transaction.
   *
   * These were two independent statements, so a failure between them produced a
   * published page with no publish event (or the reverse). Publishing is the
   * operation an admin trusts most; it must be all-or-nothing.
   */
  async transitionPageAtomic(
    pageId: string,
    patch: Record<string, unknown>,
    event: typeof cmsPublishEvents.$inferInsert,
  ) {
    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(pages)
        .set({ ...(patch as Partial<typeof pages.$inferInsert>), updatedAt: new Date() })
        .where(eq(pages.id, pageId))
        .returning();
      await tx.insert(cmsPublishEvents).values(event);
      return updated;
    });
  }

  /**
   * Flip a policy's live flag and record the audit event atomically.
   * `expectAlreadyLive` makes the call idempotent: publishing an already-live
   * policy preserves its original effective date instead of resetting it.
   */
  async setPolicyPublishedAtomic(
    policyId: string,
    isActive: boolean,
    opts: { actorId?: string | null; effectiveAt?: Date | null },
  ) {
    return this.db.transaction(async (tx) => {
      const patch: Partial<typeof policies.$inferInsert> = {
        isActive,
        updatedAt: new Date(),
      };
      if (isActive && opts.effectiveAt) patch.effectiveAt = opts.effectiveAt;

      const [updated] = await tx
        .update(policies)
        .set(patch)
        .where(and(eq(policies.id, policyId), isNull(policies.deletedAt)))
        .returning();

      if (updated) {
        await tx.insert(cmsPublishEvents).values({
          entityType: 'policy',
          entityId: policyId,
          fromStatus: isActive ? 'draft' : 'published',
          toStatus: isActive ? 'published' : 'draft',
          actorId: opts.actorId ?? null,
          notes: isActive ? 'Published' : 'Unpublished',
        });
      }
      return updated;
    });
  }

  /** Slug uniqueness probe that ignores soft-deleted rows and, optionally, one id. */
  findPolicyBySlugAny(slug: string) {
    return this.db.select().from(policies)
      .where(and(eq(policies.slug, slug), isNull(policies.deletedAt))).limit(1);
  }

  findBlogBySlugAny(slug: string) {
    return this.db.select().from(blogs)
      .where(and(eq(blogs.slug, slug), isNull(blogs.deletedAt))).limit(1);
  }

  listTemplates() {
    return this.db.select().from(cmsTemplates).where(and(isNull(cmsTemplates.deletedAt), eq(cmsTemplates.isActive, true)));
  }

  listMenus() { return this.db.select().from(cmsMenus).where(isNull(cmsMenus.deletedAt)); }

  findMenuById(id: string) {
    return this.db.select().from(cmsMenus).where(and(eq(cmsMenus.id, id), isNull(cmsMenus.deletedAt))).limit(1);
  }

  findMenuByLocation(location: string) {
    return this.db.select().from(cmsMenus).where(and(
      eq(cmsMenus.location, location), eq(cmsMenus.isActive, true), isNull(cmsMenus.deletedAt),
    )).limit(1);
  }

  listMenuItems(menuId: string) {
    return this.db.select().from(cmsMenuItems)
      .where(eq(cmsMenuItems.menuId, menuId))
      .orderBy(asc(cmsMenuItems.sortOrder));
  }

  createMenu(d: typeof cmsMenus.$inferInsert) { return this.db.insert(cmsMenus).values(d).returning(); }
  updateMenu(id: string, d: Partial<typeof cmsMenus.$inferInsert>) {
    return this.db.update(cmsMenus).set({ ...d, updatedAt: new Date() }).where(eq(cmsMenus.id, id)).returning();
  }
  softDeleteMenu(id: string) {
    return this.db.update(cmsMenus).set({ deletedAt: new Date(), updatedAt: new Date(), isActive: false }).where(eq(cmsMenus.id, id)).returning();
  }

  createMenuItem(d: typeof cmsMenuItems.$inferInsert) { return this.db.insert(cmsMenuItems).values(d).returning(); }
  updateMenuItem(id: string, d: Partial<typeof cmsMenuItems.$inferInsert>) {
    return this.db.update(cmsMenuItems).set({ ...d, updatedAt: new Date() }).where(eq(cmsMenuItems.id, id)).returning();
  }
  deleteMenuItem(id: string) {
    return this.db.delete(cmsMenuItems).where(eq(cmsMenuItems.id, id)).returning();
  }

  async replaceMenuItems(menuId: string, items: Array<{ label: string; url?: string | null; pageId?: string | null; parentId?: string | null; openInNewTab?: boolean; sortOrder?: number; isActive?: boolean }>) {
    await this.db.delete(cmsMenuItems).where(eq(cmsMenuItems.menuId, menuId));
    if (!items.length) return [];
    return this.db.insert(cmsMenuItems).values(
      items.map((item, i) => ({
        menuId,
        label: item.label,
        url: item.url ?? null,
        pageId: item.pageId ?? null,
        parentId: item.parentId ?? null,
        openInNewTab: item.openInNewTab ?? false,
        sortOrder: item.sortOrder ?? i,
        isActive: item.isActive ?? true,
      })),
    ).returning();
  }

  listActiveWidgets() {
    const now = new Date();
    return this.db.select().from(cmsWidgets).where(and(
      eq(cmsWidgets.isActive, true),
      isNull(cmsWidgets.deletedAt),
      or(sql`${cmsWidgets.startsAt} IS NULL`, sql`${cmsWidgets.startsAt} <= ${now}`),
      or(sql`${cmsWidgets.endsAt} IS NULL`, sql`${cmsWidgets.endsAt} > ${now}`),
    )).orderBy(asc(cmsWidgets.sortOrder));
  }

  listWidgets() {
    return this.db.select().from(cmsWidgets).where(isNull(cmsWidgets.deletedAt)).orderBy(asc(cmsWidgets.sortOrder));
  }

  findWidgetById(id: string) {
    return this.db.select().from(cmsWidgets).where(and(eq(cmsWidgets.id, id), isNull(cmsWidgets.deletedAt))).limit(1);
  }

  createWidget(d: typeof cmsWidgets.$inferInsert) { return this.db.insert(cmsWidgets).values(d).returning(); }
  updateWidget(id: string, d: Partial<typeof cmsWidgets.$inferInsert>) {
    return this.db.update(cmsWidgets).set({ ...d, updatedAt: new Date() }).where(eq(cmsWidgets.id, id)).returning();
  }
  softDeleteWidget(id: string) {
    return this.db.update(cmsWidgets).set({ deletedAt: new Date(), updatedAt: new Date(), isActive: false }).where(eq(cmsWidgets.id, id)).returning();
  }

  subscribeNewsletter(email: string) {
    return this.db.insert(newsletterSubscribers).values({ email: email.toLowerCase() })
      .onConflictDoNothing().returning();
  }

  async getCmsOverview() {
    const [pageStats] = await this.db.select({
      total: count(),
      published: sql<number>`count(*) FILTER (WHERE ${pages.isPublished} = true)`,
      draft: sql<number>`count(*) FILTER (WHERE ${pages.status} = 'draft')`,
    }).from(pages).where(isNull(pages.deletedAt));

    const [blogStats] = await this.db.select({ total: count() }).from(blogs).where(isNull(blogs.deletedAt));
    const [bannerStats] = await this.db.select({ total: count() }).from(banners).where(isNull(banners.deletedAt));
    const [widgetStats] = await this.db.select({ total: count() }).from(cmsWidgets).where(isNull(cmsWidgets.deletedAt));
    const [menuStats] = await this.db.select({ total: count() }).from(cmsMenus).where(isNull(cmsMenus.deletedAt));
    const [faqStats] = await this.db.select({ total: count() }).from(faqs).where(isNull(faqs.deletedAt));
    const [policyStats] = await this.db.select({ total: count() }).from(policies).where(isNull(policies.deletedAt));
    const [templateStats] = await this.db.select({ total: count() }).from(cmsTemplates).where(isNull(cmsTemplates.deletedAt));

    return {
      pages: {
        total: Number(pageStats?.total ?? 0),
        published: Number(pageStats?.published ?? 0),
        draft: Number(pageStats?.draft ?? 0),
      },
      blogs: { total: Number(blogStats?.total ?? 0) },
      banners: { total: Number(bannerStats?.total ?? 0) },
      widgets: { total: Number(widgetStats?.total ?? 0) },
      menus: { total: Number(menuStats?.total ?? 0) },
      faqs: { total: Number(faqStats?.total ?? 0) },
      policies: { total: Number(policyStats?.total ?? 0) },
      templates: { total: Number(templateStats?.total ?? 0) },
    };
  }

  // ─── Templates ─────────────────────────────────────────────────────────────

  findTemplateById(id: string) {
    return this.db.select().from(cmsTemplates).where(and(eq(cmsTemplates.id, id), isNull(cmsTemplates.deletedAt))).limit(1);
  }

  findTemplateBySlug(slug: string) {
    return this.db.select().from(cmsTemplates).where(and(eq(cmsTemplates.slug, slug), isNull(cmsTemplates.deletedAt))).limit(1);
  }

  createTemplate(d: typeof cmsTemplates.$inferInsert) {
    return this.db.insert(cmsTemplates).values(d).returning();
  }

  updateTemplate(id: string, d: Partial<typeof cmsTemplates.$inferInsert>) {
    return this.db.update(cmsTemplates).set({ ...d, updatedAt: new Date() }).where(eq(cmsTemplates.id, id)).returning();
  }

  findHomepagePage() {
    return this.db.select().from(pages).where(and(
      eq(pages.pageType, 'homepage'),
      eq(pages.isPublished, true),
      eq(pages.status, 'published'),
      isNull(pages.deletedAt),
    )).orderBy(desc(pages.publishedAt)).limit(1);
  }

  findPublishedPageBySlugLocale(slug: string, locale: string) {
    return this.db.select().from(pages).where(and(
      eq(pages.slug, slug),
      eq(pages.locale, locale),
      eq(pages.isPublished, true),
      eq(pages.status, 'published'),
      isNull(pages.deletedAt),
    )).limit(1);
  }

  listPublishEvents(opts: { entityType?: string; entityId?: string; limit?: number } = {}) {
    const conds = [];
    if (opts.entityType) conds.push(eq(cmsPublishEvents.entityType, opts.entityType));
    if (opts.entityId) conds.push(eq(cmsPublishEvents.entityId, opts.entityId));
    const where = conds.length ? and(...conds) : undefined;
    return this.db.select().from(cmsPublishEvents).where(where)
      .orderBy(desc(cmsPublishEvents.createdAt))
      .limit(opts.limit ?? 50);
  }

  listScheduledPages(now = new Date()) {
    return this.db.select().from(pages).where(and(
      eq(pages.status, 'scheduled'),
      isNull(pages.deletedAt),
      sql`${pages.scheduledAt} IS NOT NULL AND ${pages.scheduledAt} <= ${now}`,
    ));
  }

  // ─── Translations (14.5) ───────────────────────────────────────────────────

  listTranslations(pageId: string) {
    return this.db.select().from(cmsPageTranslations)
      .where(and(eq(cmsPageTranslations.pageId, pageId), isNull(cmsPageTranslations.deletedAt)));
  }

  findTranslation(pageId: string, locale: string) {
    return this.db.select().from(cmsPageTranslations).where(and(
      eq(cmsPageTranslations.pageId, pageId),
      eq(cmsPageTranslations.locale, locale),
      isNull(cmsPageTranslations.deletedAt),
    )).limit(1);
  }

  findPublishedTranslationBySlug(slug: string, locale: string) {
    return this.db.select().from(cmsPageTranslations).where(and(
      eq(cmsPageTranslations.slug, slug),
      eq(cmsPageTranslations.locale, locale),
      eq(cmsPageTranslations.isPublished, true),
      isNull(cmsPageTranslations.deletedAt),
    )).limit(1);
  }

  createTranslation(d: typeof cmsPageTranslations.$inferInsert) {
    return this.db.insert(cmsPageTranslations).values(d).returning();
  }

  updateTranslation(id: string, d: Partial<typeof cmsPageTranslations.$inferInsert>) {
    return this.db.update(cmsPageTranslations).set({ ...d, updatedAt: new Date() }).where(eq(cmsPageTranslations.id, id)).returning();
  }

  softDeleteTranslation(id: string) {
    return this.db.update(cmsPageTranslations).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(cmsPageTranslations.id, id)).returning();
  }

  // ─── Preview tokens (14.6) ─────────────────────────────────────────────────

  createPreviewToken(d: typeof cmsPreviewTokens.$inferInsert) {
    return this.db.insert(cmsPreviewTokens).values(d).returning();
  }

  findPreviewToken(token: string) {
    return this.db.select().from(cmsPreviewTokens).where(eq(cmsPreviewTokens.token, token)).limit(1);
  }

  incrementPreviewViews(id: string) {
    return this.db.update(cmsPreviewTokens)
      .set({ viewCount: sql`${cmsPreviewTokens.viewCount} + 1` })
      .where(eq(cmsPreviewTokens.id, id))
      .returning();
  }

  listPreviewTokens(pageId: string) {
    return this.db.select().from(cmsPreviewTokens)
      .where(eq(cmsPreviewTokens.pageId, pageId))
      .orderBy(desc(cmsPreviewTokens.createdAt));
  }

  // ─── Analytics (14.6) ──────────────────────────────────────────────────────

  insertContentEvent(d: typeof cmsContentEvents.$inferInsert) {
    return this.db.insert(cmsContentEvents).values(d).returning();
  }

  async getContentAnalytics(days = 30) {
    const since = new Date(Date.now() - days * 86400000);
    const rows = await this.db.select({
      eventType: cmsContentEvents.eventType,
      entityType: cmsContentEvents.entityType,
      count: count(),
    }).from(cmsContentEvents)
      .where(sql`${cmsContentEvents.createdAt} >= ${since}`)
      .groupBy(cmsContentEvents.eventType, cmsContentEvents.entityType);

    const topPages = await this.db.select({
      entityId: cmsContentEvents.entityId,
      views: count(),
    }).from(cmsContentEvents)
      .where(and(
        eq(cmsContentEvents.eventType, 'page_view'),
        sql`${cmsContentEvents.createdAt} >= ${since}`,
      ))
      .groupBy(cmsContentEvents.entityId)
      .orderBy(desc(count()))
      .limit(10);

    return { byType: rows, topPages, days };
  }
}
