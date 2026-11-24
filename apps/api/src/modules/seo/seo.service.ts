import { Injectable, Logger } from '@nestjs/common';
import { SeoRepository } from './seo.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';
import { MetaEngineService } from './engines/meta-engine.service';
import { SchemaEngineService } from './engines/schema-engine.service';
import { SlugManagerService } from './engines/slug-manager.service';
import { SeoAuditService } from './engines/seo-audit.service';
import { SitemapEngineService } from './engines/sitemap-engine.service';
import { SeoJobsService } from './engines/seo-jobs.service';

@Injectable()
export class SeoService {
  private readonly logger = new Logger(SeoService.name);

  constructor(
    private readonly repo: SeoRepository,
    private readonly redis: RedisService,
    private readonly metaEngine: MetaEngineService,
    private readonly schemaEngine: SchemaEngineService,
    private readonly slugManager: SlugManagerService,
    private readonly auditService: SeoAuditService,
    private readonly sitemapEngine: SitemapEngineService,
    private readonly seoJobs: SeoJobsService,
  ) {}

  // ─── Meta Resolution ────────────────────────────────────────────────────────

  async getMetadata(path: string) {
    const cacheKey = `seo:meta:${path}`;
    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;
    const [meta] = await this.repo.findByPath(path);
    if (meta) await this.redis.setJson(cacheKey, meta, CACHE_TTL.LONG);
    return meta ?? null;
  }

  async resolveFullMeta(ctx: Parameters<MetaEngineService['resolve']>[0]) {
    const cacheKey = `seo:full:${ctx.entityType}:${ctx.entityId ?? ctx.path ?? ''}`;
    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;
    const result = await this.metaEngine.resolve(ctx);
    await this.redis.setJson(cacheKey, result, CACHE_TTL.MEDIUM);
    return result;
  }

  upsertMetadata(data: Record<string, unknown>) {
    this.invalidateCache(data.path as string | undefined, data.entityType as string | undefined, data.entityId as string | undefined);
    return this.repo.upsertByPath(data as never);
  }

  upsertEntityMetadata(data: Record<string, unknown>) {
    this.invalidateCache(undefined, data.entityType as string, data.entityId as string);
    return this.repo.upsertByEntity(data as never);
  }

  listMetadata(page = 1, limit = 50) {
    return this.repo.listAll(page, limit);
  }

  deleteMetadata(id: string) {
    return this.repo.deleteMetadata(id);
  }

  // ─── Templates ──────────────────────────────────────────────────────────────

  listTemplates() {
    return this.repo.listTemplates();
  }

  getTemplate(entityType: string) {
    return this.repo.findTemplate(entityType).then(([t]) => t ?? null);
  }

  upsertTemplate(data: Record<string, unknown>) {
    return this.repo.upsertTemplate(data as never);
  }

  // ─── Redirects ──────────────────────────────────────────────────────────────

  async resolveRedirect(fromPath: string) {
    const cacheKey = `seo:redir:${fromPath}`;
    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;
    const [r] = await this.repo.findRedirect(fromPath);
    if (r) {
      await this.redis.setJson(cacheKey, r, CACHE_TTL.LONG);
      await this.repo.incrementRedirectHit(fromPath);
      return r;
    }
    // No explicit redirect row: fall back to slug history so a renamed
    // product, category or brand still resolves even if its redirect row was
    // removed. Cached for the same window as a real redirect.
    //
    // The fallback is best-effort. slug_history was created only by 0031,
    // which the production journal skipped, so this lookup threw and every
    // path without a redirect row answered 500 (live, 2026-10-31). A failed
    // fallback now means "no redirect", the same answer the storefront acts on.
    let historical: Awaited<ReturnType<SeoService['resolveFromSlugHistory']>> = null;
    try {
      historical = await this.resolveFromSlugHistory(fromPath);
    } catch (err) {
      this.logger.warn(`Slug-history redirect lookup failed for ${fromPath}: ${(err as Error).message}`);
      return null;
    }
    if (historical) await this.redis.setJson(cacheKey, historical, CACHE_TTL.LONG);
    return historical;
  }

  private static readonly SLUG_PATH_PREFIXES: Record<string, string> = {
    products: 'product',
    categories: 'category',
    brands: 'brand',
    collections: 'collection',
    blog: 'blog',
  };

  private async resolveFromSlugHistory(fromPath: string) {
    const match = /^\/([a-z]+)\/([^/?#]+)\/?$/i.exec(fromPath);
    if (!match) return null;
    const entityType = SeoService.SLUG_PATH_PREFIXES[match[1]!.toLowerCase()];
    if (!entityType) return null;
    let slug: string;
    try {
      slug = decodeURIComponent(match[2]!);
    } catch {
      return null;
    }
    const [row] = await this.repo.findByHistoricalSlug(slug, entityType);
    if (!row?.redirectedTo) return null;
    return { fromPath, toPath: row.redirectedTo, statusCode: 301, isActive: true, source: 'slug_history' };
  }

  listRedirects(page = 1, limit = 100) {
    return this.repo.listRedirects(page, limit);
  }

  /**
   * Redirect writes must clear the resolved cache.
   *
   * `resolveRedirect` caches for CACHE_TTL.LONG (an hour) and `invalidateCache`
   * only ever cleared `seo:meta:` and `seo:full:` — so editing or deleting a
   * redirect left the old 301 serving for up to an hour, which for a redirect
   * pointing somewhere wrong is an hour of misrouted traffic and lost link
   * equity.
   */
  private async invalidateRedirect(fromPath?: string | null) {
    if (!fromPath) return;
    await this.redis.del(`seo:redir:${fromPath}`).catch(() => null);
  }

  async createRedirect(data: Record<string, unknown>) {
    const rows = await this.repo.createRedirect(data as never);
    await this.invalidateRedirect(data.fromPath as string | undefined);
    return rows;
  }

  async updateRedirect(id: string, data: Record<string, unknown>) {
    // Clear both paths: the row may be moving from one fromPath to another, and
    // the old key would otherwise keep serving the previous destination.
    const [existing] = await this.repo.findRedirectById(id);
    const rows = await this.repo.updateRedirect(id, data as never);
    await Promise.all([
      this.invalidateRedirect(existing?.fromPath),
      this.invalidateRedirect(data.fromPath as string | undefined),
    ]);
    return rows;
  }

  async deleteRedirect(id: string) {
    const [existing] = await this.repo.findRedirectById(id);
    const result = await this.repo.deleteRedirect(id);
    await this.invalidateRedirect(existing?.fromPath);
    return result;
  }

  // ─── Slug Manager ───────────────────────────────────────────────────────────

  generateSlug(input: string) {
    return { slug: this.slugManager.generate(input) };
  }

  validateSlug(slug: string) {
    return this.slugManager.validate(slug);
  }

  async onSlugChange(opts: Parameters<SlugManagerService['onSlugChange']>[0]) {
    return this.slugManager.onSlugChange(opts);
  }

  getSlugHistory(entityType: string, entityId: string) {
    return this.repo.findSlugHistory(entityType, entityId);
  }

  // ─── Schema Engine ──────────────────────────────────────────────────────────

  buildOrganizationSchema() {
    return this.schemaEngine.organization();
  }

  buildWebsiteSchema() {
    return this.schemaEngine.website();
  }

  buildProductSchema(data: Parameters<SchemaEngineService['product']>[0]) {
    return this.schemaEngine.product(data);
  }

  buildCollectionSchema(data: Parameters<SchemaEngineService['collectionPage']>[0]) {
    return this.schemaEngine.collectionPage(data);
  }

  buildBrandSchema(data: Parameters<SchemaEngineService['brand']>[0]) {
    return this.schemaEngine.brand(data);
  }

  buildArticleSchema(data: Parameters<SchemaEngineService['article']>[0]) {
    return this.schemaEngine.article(data);
  }

  buildFaqSchema(faqs: Array<{ question: string; answer: string }>) {
    return this.schemaEngine.faqPage(faqs);
  }

  buildBreadcrumbSchema(items: Array<{ name: string; href: string }>) {
    return this.schemaEngine.breadcrumb(items);
  }

  // ─── SEO Audit ──────────────────────────────────────────────────────────────

  async auditEntity(data: Parameters<SeoAuditService['runAndSave']>[0]) {
    return this.auditService.runAndSave(data);
  }

  getAuditHistory(entityType: string, entityId: string) {
    return this.repo.getLatestAudit(entityType, entityId);
  }

  listAudits(entityType?: string, page = 1, limit = 50) {
    return this.repo.listAudits(entityType, page, limit);
  }

  getScore(entityType: string, entityId: string) {
    return this.repo.getScore(entityType, entityId).then(([s]) => s ?? null);
  }

  listLowScores(threshold = 50, limit = 50) {
    return this.repo.listLowScores(threshold, limit);
  }

  // ─── FAQs ───────────────────────────────────────────────────────────────────

  getFaqs(entityType: string, entityId: string) {
    return this.repo.listFaqs(entityType, entityId);
  }

  addFaq(data: Record<string, unknown>) {
    return this.repo.insertFaq(data as never);
  }

  updateFaq(id: string, data: Record<string, unknown>) {
    return this.repo.updateFaq(id, data as never);
  }

  deleteFaq(id: string) {
    return this.repo.deleteFaq(id);
  }

  bulkInsertFaqs(items: Array<Record<string, unknown>>) {
    return this.repo.insertManyFaqs(items as never);
  }

  // ─── Keywords ───────────────────────────────────────────────────────────────

  getKeywords(entityType: string, entityId: string) {
    return this.repo.listKeywords(entityType, entityId);
  }

  addKeyword(data: Record<string, unknown>) {
    return this.repo.insertKeyword(data as never);
  }

  deleteKeyword(id: string) {
    return this.repo.deleteKeyword(id);
  }

  // ─── Internal Links ─────────────────────────────────────────────────────────

  getInternalLinks(entityType: string, entityId: string) {
    return this.repo.listInternalLinks(entityType, entityId);
  }

  addInternalLink(data: Record<string, unknown>) {
    return this.repo.insertInternalLink(data as never);
  }

  // ─── Sitemap ────────────────────────────────────────────────────────────────

  async buildSitemapXml(entries: Parameters<SitemapEngineService['buildXml']>[0]) {
    return this.sitemapEngine.buildXml(entries);
  }

  async buildSitemapIndex(sitemaps: Parameters<SitemapEngineService['buildIndexXml']>[0]) {
    return this.sitemapEngine.buildIndexXml(sitemaps);
  }

  async processSitemapQueue() {
    return this.sitemapEngine.processPendingQueue();
  }

  enqueueSitemap(entityType: string, entityId: string) {
    return this.seoJobs.enqueueSitemapJob(entityType, entityId);
  }

  // ─── Analytics / Dashboard ──────────────────────────────────────────────────

  async getDashboardStats() {
    // Each half is read on its own. Both tables come from migration 0031,
    // which production skipped: one missing table used to answer 500 and blank
    // the whole SEO dashboard, control-center findings included.
    const safe = async <T>(label: string, run: () => PromiseLike<T[]>): Promise<T[]> => {
      try {
        return await run();
      } catch (err) {
        this.logger.warn(`SEO dashboard: ${label} unavailable: ${(err as Error).message}`);
        return [];
      }
    };
    const [lowScores, recentAudits] = await Promise.all([
      safe('low scores', () => this.repo.listLowScores(50, 10)),
      safe('recent audits', () => this.repo.listAudits(undefined, 1, 5)),
    ]);
    return { lowScores, recentAudits };
  }

  // ─── Private ────────────────────────────────────────────────────────────────

  private async invalidateCache(path?: string, entityType?: string, entityId?: string) {
    if (path) await this.redis.del(`seo:meta:${path}`);
    if (entityType && entityId) {
      await this.redis.del(`seo:full:${entityType}:${entityId}`);
    }
  }
}
