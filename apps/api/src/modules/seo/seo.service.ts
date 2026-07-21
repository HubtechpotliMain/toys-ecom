import { Injectable } from '@nestjs/common';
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
    }
    return r ?? null;
  }

  listRedirects(page = 1, limit = 100) {
    return this.repo.listRedirects(page, limit);
  }

  createRedirect(data: Record<string, unknown>) {
    return this.repo.createRedirect(data as never);
  }

  updateRedirect(id: string, data: Record<string, unknown>) {
    return this.repo.updateRedirect(id, data as never);
  }

  deleteRedirect(id: string) {
    return this.repo.deleteRedirect(id);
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
    const [lowScores, recentAudits] = await Promise.all([
      this.repo.listLowScores(50, 10),
      this.repo.listAudits(undefined, 1, 5),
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
