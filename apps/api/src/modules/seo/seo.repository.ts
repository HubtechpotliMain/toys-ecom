import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import {
  createDatabase,
  metaTemplates,
  redirects,
  seoAuditLog,
  seoFaqs,
  seoInternalLinks,
  seoKeywords,
  seoMetadata,
  seoScores,
  sitemapQueue,
  slugHistory,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SeoRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  // ─── SEO Metadata ──────────────────────────────────────────────────────────

  findByPath(path: string) {
    return this.db.select().from(seoMetadata).where(eq(seoMetadata.path, path)).limit(1);
  }

  findByEntity(type: string, entityId: string) {
    return this.db
      .select()
      .from(seoMetadata)
      .where(and(eq(seoMetadata.entityType, type), eq(seoMetadata.entityId, entityId)))
      .limit(1);
  }

  upsertByPath(d: typeof seoMetadata.$inferInsert) {
    return this.db
      .insert(seoMetadata)
      .values(d)
      .onConflictDoUpdate({ target: seoMetadata.path, set: { ...d, updatedAt: new Date() } })
      .returning();
  }

  upsertByEntity(d: typeof seoMetadata.$inferInsert) {
    return this.db
      .insert(seoMetadata)
      .values(d)
      .onConflictDoNothing()
      .returning();
  }

  listAll(page = 1, limit = 50) {
    const offset = (page - 1) * limit;
    return this.db.select().from(seoMetadata).orderBy(desc(seoMetadata.updatedAt)).limit(limit).offset(offset);
  }

  deleteMetadata(id: string) {
    return this.db.delete(seoMetadata).where(eq(seoMetadata.id, id));
  }

  // ─── Meta Templates ────────────────────────────────────────────────────────

  findTemplate(entityType: string) {
    return this.db.select().from(metaTemplates).where(eq(metaTemplates.entityType, entityType)).limit(1);
  }

  listTemplates() {
    return this.db.select().from(metaTemplates).orderBy(metaTemplates.entityType);
  }

  upsertTemplate(d: typeof metaTemplates.$inferInsert) {
    return this.db
      .insert(metaTemplates)
      .values(d)
      .onConflictDoUpdate({ target: metaTemplates.entityType, set: { ...d, updatedAt: new Date() } })
      .returning();
  }

  // ─── Redirects ─────────────────────────────────────────────────────────────

  listRedirects(page = 1, limit = 100) {
    const offset = (page - 1) * limit;
    return this.db.select().from(redirects).where(eq(redirects.isActive, true)).orderBy(desc(redirects.updatedAt)).limit(limit).offset(offset);
  }

  findRedirect(fromPath: string) {
    return this.db.select().from(redirects).where(eq(redirects.fromPath, fromPath)).limit(1);
  }

  /** Used before an update or delete, to invalidate the cache key of the path being replaced. */
  findRedirectById(id: string) {
    return this.db
      .select({ id: redirects.id, fromPath: redirects.fromPath })
      .from(redirects)
      .where(eq(redirects.id, id))
      .limit(1);
  }

  createRedirect(d: typeof redirects.$inferInsert) {
    return this.db.insert(redirects).values(d).returning();
  }

  updateRedirect(id: string, d: Partial<typeof redirects.$inferInsert>) {
    return this.db.update(redirects).set({ ...d, updatedAt: new Date() }).where(eq(redirects.id, id)).returning();
  }

  deleteRedirect(id: string) {
    return this.db.update(redirects).set({ isActive: false, updatedAt: new Date() }).where(eq(redirects.id, id)).returning();
  }

  incrementRedirectHit(fromPath: string) {
    return this.db
      .update(redirects)
      .set({ hitCount: sql`hit_count + 1`, lastHitAt: new Date() })
      .where(eq(redirects.fromPath, fromPath));
  }

  // ─── Slug History ──────────────────────────────────────────────────────────

  insertSlugHistory(d: typeof slugHistory.$inferInsert) {
    return this.db.insert(slugHistory).values(d).returning();
  }

  findSlugHistory(entityType: string, entityId: string) {
    return this.db
      .select()
      .from(slugHistory)
      .where(and(eq(slugHistory.entityType, entityType), eq(slugHistory.entityId, entityId)))
      .orderBy(desc(slugHistory.createdAt));
  }

  findByHistoricalSlug(slug: string, entityType?: string) {
    const conds = [eq(slugHistory.slug, slug)];
    if (entityType) conds.push(eq(slugHistory.entityType, entityType));
    // Newest first: a slug renamed twice must resolve to its latest home.
    return this.db.select().from(slugHistory).where(and(...conds)).orderBy(desc(slugHistory.createdAt)).limit(1);
  }

  // ─── SEO Audit ─────────────────────────────────────────────────────────────

  insertAudit(d: typeof seoAuditLog.$inferInsert) {
    return this.db.insert(seoAuditLog).values(d).returning();
  }

  listAudits(entityType?: string, page = 1, limit = 50) {
    const offset = (page - 1) * limit;
    const q = this.db.select().from(seoAuditLog).orderBy(desc(seoAuditLog.auditedAt)).limit(limit).offset(offset);
    return entityType ? q.where(eq(seoAuditLog.entityType, entityType)) : q;
  }

  getLatestAudit(entityType: string, entityId: string) {
    return this.db
      .select()
      .from(seoAuditLog)
      .where(and(eq(seoAuditLog.entityType, entityType), eq(seoAuditLog.entityId, entityId)))
      .orderBy(desc(seoAuditLog.auditedAt))
      .limit(1);
  }

  // ─── SEO Scores ────────────────────────────────────────────────────────────

  upsertScore(d: typeof seoScores.$inferInsert) {
    return this.db
      .insert(seoScores)
      .values(d)
      .onConflictDoUpdate({
        target: [seoScores.entityType, seoScores.entityId],
        set: { ...d, updatedAt: new Date() },
      })
      .returning();
  }

  getScore(entityType: string, entityId: string) {
    return this.db
      .select()
      .from(seoScores)
      .where(and(eq(seoScores.entityType, entityType), eq(seoScores.entityId, entityId)))
      .limit(1);
  }

  listLowScores(threshold = 50, limit = 50) {
    return this.db
      .select()
      .from(seoScores)
      .where(lt(seoScores.overallScore, threshold))
      .orderBy(seoScores.overallScore)
      .limit(limit);
  }

  // ─── SEO FAQs ──────────────────────────────────────────────────────────────

  listFaqs(entityType: string, entityId: string) {
    return this.db
      .select()
      .from(seoFaqs)
      .where(and(eq(seoFaqs.entityType, entityType), eq(seoFaqs.entityId, entityId), eq(seoFaqs.isActive, true)))
      .orderBy(seoFaqs.sortOrder);
  }

  insertFaq(d: typeof seoFaqs.$inferInsert) {
    return this.db.insert(seoFaqs).values(d).returning();
  }

  updateFaq(id: string, d: Partial<typeof seoFaqs.$inferInsert>) {
    return this.db.update(seoFaqs).set({ ...d, updatedAt: new Date() }).where(eq(seoFaqs.id, id)).returning();
  }

  deleteFaq(id: string) {
    return this.db.update(seoFaqs).set({ isActive: false }).where(eq(seoFaqs.id, id));
  }

  insertManyFaqs(items: (typeof seoFaqs.$inferInsert)[]) {
    return this.db.insert(seoFaqs).values(items).returning();
  }

  // ─── SEO Keywords ──────────────────────────────────────────────────────────

  listKeywords(entityType: string, entityId: string) {
    return this.db
      .select()
      .from(seoKeywords)
      .where(and(eq(seoKeywords.entityType, entityType), eq(seoKeywords.entityId, entityId)))
      .orderBy(desc(seoKeywords.isPrimary), seoKeywords.keyword);
  }

  insertKeyword(d: typeof seoKeywords.$inferInsert) {
    return this.db.insert(seoKeywords).values(d).returning();
  }

  deleteKeyword(id: string) {
    return this.db.delete(seoKeywords).where(eq(seoKeywords.id, id));
  }

  // ─── Internal Links ────────────────────────────────────────────────────────

  listInternalLinks(sourceEntityType: string, sourceEntityId: string) {
    return this.db
      .select()
      .from(seoInternalLinks)
      .where(
        and(
          eq(seoInternalLinks.sourceEntityType, sourceEntityType),
          eq(seoInternalLinks.sourceEntityId, sourceEntityId),
          eq(seoInternalLinks.isActive, true),
        ),
      )
      .orderBy(desc(seoInternalLinks.relevanceScore));
  }

  insertInternalLink(d: typeof seoInternalLinks.$inferInsert) {
    return this.db.insert(seoInternalLinks).values(d).returning();
  }

  // ─── Sitemap Queue ─────────────────────────────────────────────────────────

  enqueueSitemap(entityType: string, entityId: string, action: string = 'upsert') {
    return this.db
      .insert(sitemapQueue)
      .values({ entityType, entityId, action })
      .onConflictDoNothing()
      .returning();
  }

  listPendingSitemapQueue() {
    return this.db
      .select()
      .from(sitemapQueue)
      .where(isNull(sitemapQueue.processedAt))
      .limit(500);
  }

  markSitemapProcessed(id: string) {
    return this.db.update(sitemapQueue).set({ processedAt: new Date() }).where(eq(sitemapQueue.id, id));
  }
}
