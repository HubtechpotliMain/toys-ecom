import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SeoService } from './seo.service';
import { SeoControlCenterService } from './engines/seo-control-center.service';
import { SeoHealthService } from './health/seo-health.service';
import { ProductSeoScoreService } from './quality/product-seo-score.service';
import { SCORE_CHECKS, type ScoreBand } from './quality/product-seo-score';
import { SeoJobsService } from './engines/seo-jobs.service';
import { GoogleSeoService } from './google/google-seo.service';
import { SeoEntitySearchService } from './entities/seo-entity-search.service';

@ApiTags('seo')
@Controller()
export class SeoController {
  constructor(
    private readonly seo: SeoService,
    private readonly controlCenter: SeoControlCenterService,
    private readonly health: SeoHealthService,
    private readonly seoJobs: SeoJobsService,
    private readonly productScores: ProductSeoScoreService,
    private readonly google: GoogleSeoService,
    private readonly entities: SeoEntitySearchService,
  ) {}

  // ─── Public Endpoints (called by web app SSR) ────────────────────────────

  @Public()
  @Get('seo/metadata')
  @ApiOperation({ summary: 'Get SEO metadata for a path' })
  metadata(@Query('path') path: string) {
    return this.seo.getMetadata(path);
  }

  @Public()
  @Get('seo/redirect')
  @ApiOperation({ summary: 'Resolve a redirect for a path' })
  redirect(@Query('from') from: string) {
    return this.seo.resolveRedirect(from);
  }

  @Public()
  @Get('seo/slug/generate')
  @ApiOperation({ summary: 'Generate a URL-safe slug from a string' })
  generateSlug(@Query('input') input: string) {
    return this.seo.generateSlug(input);
  }

  @Public()
  @Get('seo/slug/validate')
  @ApiOperation({ summary: 'Validate a slug' })
  validateSlug(@Query('slug') slug: string) {
    return this.seo.validateSlug(slug);
  }

  @Public()
  @Get('seo/schemas/organization')
  @ApiOperation({ summary: 'Get Organization schema markup' })
  orgSchema() {
    return this.seo.buildOrganizationSchema();
  }

  @Public()
  @Get('seo/schemas/website')
  @ApiOperation({ summary: 'Get WebSite schema markup' })
  websiteSchema() {
    return this.seo.buildWebsiteSchema();
  }

  // The admin client prefixes every call with /admin. These two previews only
  // existed at the public path, so the admin "Schema Preview" tab answered
  // "Cannot GET /v1/admin/seo/schemas/organization".
  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/schemas/organization')
  @ApiOperation({ summary: 'Organization schema markup (admin preview)' })
  adminOrgSchema() {
    return this.seo.buildOrganizationSchema();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/schemas/website')
  @ApiOperation({ summary: 'WebSite schema markup (admin preview)' })
  adminWebsiteSchema() {
    return this.seo.buildWebsiteSchema();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/entities')
  @ApiOperation({ summary: 'Find a product, category, brand, collection, blog post or page by name' })
  searchEntities(@Query('type') type: string, @Query('q') q?: string, @Query('limit') limit?: string) {
    return this.entities.search(type, q, Number(limit) || 12);
  }

  // ─── Admin Metadata ──────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/metadata')
  @ApiOperation({ summary: 'Get SEO metadata for a path (admin)' })
  adminMetadata(@Query('path') path: string) {
    return this.seo.getMetadata(path);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/metadata/list')
  @ApiOperation({ summary: 'List all SEO metadata overrides' })
  listMetadata(@Query('page') page = '1', @Query('limit') limit = '50') {
    return this.seo.listMetadata(+page, +limit);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/metadata')
  @ApiOperation({ summary: 'Upsert SEO metadata for a path' })
  upsertMetadata(@Body() body: Record<string, unknown>) {
    return this.seo.upsertMetadata(body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/metadata/entity')
  @ApiOperation({ summary: 'Upsert SEO metadata for an entity' })
  upsertEntityMetadata(@Body() body: Record<string, unknown>) {
    return this.seo.upsertEntityMetadata(body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Delete('admin/seo/metadata/:id')
  @ApiOperation({ summary: 'Delete a SEO metadata override' })
  deleteMetadata(@Param('id') id: string) {
    return this.seo.deleteMetadata(id);
  }

  // ─── Templates ───────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:template')
  @Get('admin/seo/templates')
  @ApiOperation({ summary: 'List all SEO templates' })
  listTemplates() {
    return this.seo.listTemplates();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:template')
  @Get('admin/seo/templates/:entityType')
  @ApiOperation({ summary: 'Get a specific SEO template' })
  getTemplate(@Param('entityType') entityType: string) {
    return this.seo.getTemplate(entityType);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:template')
  @Post('admin/seo/templates')
  @ApiOperation({ summary: 'Create or update a SEO template' })
  upsertTemplate(@Body() body: Record<string, unknown>) {
    return this.seo.upsertTemplate(body);
  }

  // ─── Redirects ───────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:redirect')
  @Get('admin/seo/redirects')
  @ApiOperation({ summary: 'List all redirects' })
  listRedirects(@Query('page') page = '1', @Query('limit') limit = '100') {
    return this.seo.listRedirects(+page, +limit);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:redirect')
  @Post('admin/seo/redirects')
  @ApiOperation({ summary: 'Create a redirect' })
  createRedirect(@Body() body: Record<string, unknown>) {
    return this.seo.createRedirect(body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:redirect')
  @Patch('admin/seo/redirects/:id')
  @ApiOperation({ summary: 'Update a redirect' })
  updateRedirect(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.seo.updateRedirect(id, body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:redirect')
  @Delete('admin/seo/redirects/:id')
  @ApiOperation({ summary: 'Delete a redirect' })
  deleteRedirect(@Param('id') id: string) {
    return this.seo.deleteRedirect(id);
  }

  // ─── Slug Manager ────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Get('admin/seo/slug/history/:entityType/:entityId')
  @ApiOperation({ summary: 'Get slug change history for an entity' })
  slugHistory(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.seo.getSlugHistory(entityType, entityId);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/slug/change')
  @ApiOperation({ summary: 'Handle a slug change (creates redirect and history)' })
  onSlugChange(@Body() body: Record<string, unknown>) {
    return this.seo.onSlugChange(body as never);
  }

  // ─── Schema Preview ──────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Post('admin/seo/schemas/product')
  @ApiOperation({ summary: 'Preview Product schema for an entity' })
  previewProductSchema(@Body() body: Record<string, unknown>) {
    return this.seo.buildProductSchema(body as never);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Post('admin/seo/schemas/collection')
  @ApiOperation({ summary: 'Preview Collection schema' })
  previewCollectionSchema(@Body() body: Record<string, unknown>) {
    return this.seo.buildCollectionSchema(body as never);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Post('admin/seo/schemas/article')
  @ApiOperation({ summary: 'Preview Article/Blog schema' })
  previewArticleSchema(@Body() body: Record<string, unknown>) {
    return this.seo.buildArticleSchema(body as never);
  }

  // ─── Audit ───────────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:audit')
  @Post('admin/seo/audit')
  @ApiOperation({ summary: 'Run a SEO audit for an entity' })
  auditEntity(@Body() body: Record<string, unknown>) {
    return this.seo.auditEntity(body as never);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:audit')
  @Get('admin/seo/audit/list')
  @ApiOperation({ summary: 'List recent audits' })
  listAudits(
    @Query('entityType') entityType?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.seo.listAudits(entityType, +page, +limit);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:audit')
  @Get('admin/seo/audit/:entityType/:entityId')
  @ApiOperation({ summary: 'Get latest audit for an entity' })
  getAudit(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.seo.getAuditHistory(entityType, entityId);
  }

  // ─── Scores ──────────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/scores/low')
  @ApiOperation({ summary: 'List entities with low SEO scores' })
  lowScores(@Query('threshold') threshold = '50', @Query('limit') limit = '50') {
    return this.seo.listLowScores(+threshold, +limit);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/scores/:entityType/:entityId')
  @ApiOperation({ summary: 'Get SEO score for a specific entity' })
  getScore(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.seo.getScore(entityType, entityId);
  }

  // ─── FAQs ────────────────────────────────────────────────────────────────

  @Public()
  @Get('seo/faqs/:entityType/:entityId')
  @ApiOperation({ summary: 'Get SEO FAQs for an entity' })
  getFaqs(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.seo.getFaqs(entityType, entityId);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/faqs')
  @ApiOperation({ summary: 'Add a FAQ for an entity' })
  addFaq(@Body() body: Record<string, unknown>) {
    return this.seo.addFaq(body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Patch('admin/seo/faqs/:id')
  @ApiOperation({ summary: 'Update a FAQ' })
  updateFaq(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.seo.updateFaq(id, body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Delete('admin/seo/faqs/:id')
  @ApiOperation({ summary: 'Delete a FAQ' })
  deleteFaq(@Param('id') id: string) {
    return this.seo.deleteFaq(id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/faqs/bulk')
  @ApiOperation({ summary: 'Bulk insert FAQs for an entity' })
  bulkFaqs(@Body() body: { items: Array<Record<string, unknown>> }) {
    return this.seo.bulkInsertFaqs(body.items);
  }

  // ─── Keywords ────────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/keywords/:entityType/:entityId')
  @ApiOperation({ summary: 'Get keyword suggestions for an entity' })
  getKeywords(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.seo.getKeywords(entityType, entityId);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/keywords')
  @ApiOperation({ summary: 'Add a keyword for an entity' })
  addKeyword(@Body() body: Record<string, unknown>) {
    return this.seo.addKeyword(body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Delete('admin/seo/keywords/:id')
  @ApiOperation({ summary: 'Delete a keyword' })
  deleteKeyword(@Param('id') id: string) {
    return this.seo.deleteKeyword(id);
  }

  // ─── Internal Links ──────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/links/:entityType/:entityId')
  @ApiOperation({ summary: 'Get internal link suggestions for an entity' })
  getLinks(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.seo.getInternalLinks(entityType, entityId);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/links')
  @ApiOperation({ summary: 'Add an internal link suggestion' })
  addLink(@Body() body: Record<string, unknown>) {
    return this.seo.addInternalLink(body);
  }

  // ─── Sitemap ─────────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:write')
  @Post('admin/seo/sitemap/process')
  @ApiOperation({ summary: 'Process the sitemap queue' })
  processSitemap() {
    return this.seo.processSitemapQueue();
  }

  // ─── Dashboard ───────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/dashboard')
  @ApiOperation({ summary: 'Get SEO dashboard stats' })
  dashboard() {
    return this.seo.getDashboardStats();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/control-center')
  @ApiOperation({ summary: 'Catalogue-wide SEO findings, AI usage and job health' })
  controlCenterOverview() {
    return this.controlCenter.overview();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/product-quality')
  @ApiOperation({ summary: 'Product SEO quality scores with the failed checks per product' })
  productQuality(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('band') band?: string,
    @Query('missing') missing?: string,
    @Query('q') q?: string,
  ) {
    const bands: ScoreBand[] = ['excellent', 'good', 'needs_work', 'poor'];
    return this.productScores.list({
      page: Number(page) || 1,
      limit: Number(limit) || 25,
      band: bands.find((b) => b === band),
      missing: SCORE_CHECKS.some((c) => c.key === missing) ? missing : undefined,
      q: typeof q === 'string' ? q.slice(0, 80) : undefined,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/google')
  @ApiOperation({ summary: 'Google connection status and the latest stored Search Console / GA4 / PageSpeed snapshot' })
  async googleOverview() {
    return { status: this.google.status(), latest: await this.google.latest() };
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:audit')
  @Post('admin/seo/google/sync')
  @ApiOperation({ summary: 'Pull Search Console, GA4 and PageSpeed data now' })
  googleSync() {
    return this.google.sync();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/health')
  @ApiOperation({ summary: 'Latest daily SEO health snapshot and the score history' })
  async healthOverview(@Query('days') days?: string) {
    const [latest, history] = await Promise.all([this.health.latest(), this.health.history(Number(days) || 30)]);
    return { latest, history };
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:audit')
  @Post('admin/seo/health/run')
  @ApiOperation({ summary: 'Start an SEO health run now' })
  runHealth() {
    return this.seoJobs.enqueueHealthRun();
  }
}
