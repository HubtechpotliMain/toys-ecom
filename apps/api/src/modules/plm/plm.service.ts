import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { BulkOperationType, PlmDashboardResponse, PlmSearchQuery, PlmSearchResponse, ProductHealthScore, ProductReadiness } from '@repo/types';
import { PlmRepository } from './plm.repository';
import { CatalogService } from '../catalog/catalog.service';
import { ProductWorkflowService } from './governance/product-workflow.service';
import { ProductPublishingService } from './governance/product-publishing.service';
import { ProductQualityService } from './governance/product-quality.service';
import { ProductVersionService } from './governance/product-version.service';
import { ProductActivityService } from './governance/product-activity.service';
import { BulkOperationService } from './governance/bulk-operation.service';
import { AdminNotificationService } from './governance/admin-notification.service';
import type { GovernanceContext } from './governance/governance.types';
import { ProductAnalyticsService } from './intelligence/product-analytics.service';
import { ProductRelationshipService } from './intelligence/product-relationship.service';
import { ImportExportService } from './intelligence/import-export.service';
import { ProductValidationService } from './intelligence/product-validation.service';
import type { LeaderboardType } from '@repo/types';

function computeHealth(input: {
  hasImages: boolean;
  hasSeo: boolean;
  hasDescription: boolean;
  hasVariants: boolean;
  hasPricing: boolean;
}): ProductHealthScore {
  const breakdown = {
    images: input.hasImages,
    seo: input.hasSeo,
    description: input.hasDescription,
    variants: input.hasVariants,
    pricing: input.hasPricing,
    inventory: true,
    shipping: true,
    attributes: true,
    media: true,
  };
  const keys = Object.keys(breakdown) as Array<keyof typeof breakdown>;
  const score = Math.round((keys.filter((k) => breakdown[k]).length / keys.length) * 100);
  return { score, breakdown };
}

@Injectable()
export class PlmService {
  constructor(
    private readonly repo: PlmRepository,
    private readonly catalog: CatalogService,
    private readonly workflow: ProductWorkflowService,
    private readonly publishing: ProductPublishingService,
    private readonly qualityService: ProductQualityService,
    private readonly versions: ProductVersionService,
    private readonly activity: ProductActivityService,
    private readonly bulk: BulkOperationService,
    private readonly adminNotifications: AdminNotificationService,
    private readonly analytics: ProductAnalyticsService,
    private readonly relationships: ProductRelationshipService,
    private readonly importExport: ImportExportService,
    private readonly validation: ProductValidationService,
  ) {}

  async dashboard(): Promise<PlmDashboardResponse> {
    const [kpis, createdPerMonth, statusDistribution, categoryDistribution, brandDistribution, recentlyEdited] =
      await Promise.all([
        this.repo.dashboardKpis(),
        this.repo.createdPerMonth(12),
        this.repo.statusDistribution(),
        this.repo.categoryDistribution(10),
        this.repo.brandDistribution(10),
        this.repo.recentlyEdited(10),
      ]);

    const inventoryStatus = [
      { key: 'low_stock', value: kpis.lowStockProducts },
      { key: 'out_of_stock', value: kpis.outOfStockProducts },
    ];

    return {
      kpis,
      createdPerMonth,
      statusDistribution: statusDistribution.map((r) => ({ key: r.key ?? 'unknown', value: Number(r.value ?? 0) })),
      inventoryStatus,
      categoryDistribution,
      brandDistribution,
      recentlyEdited: recentlyEdited.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        status: (p.status as never) ?? 'draft',
        updatedAt: p.updatedAt.toISOString(),
      })),
    };
  }

  async search(query: PlmSearchQuery): Promise<PlmSearchResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const [rows, [countRow]] = await Promise.all([
      this.repo.listForSearch({
        q: query.q,
        status: query.status,
        categoryId: query.categoryId,
        brandId: query.brandId,
        limit,
        offset,
      }),
      this.repo.countForSearch({
        q: query.q,
        status: query.status,
        categoryId: query.categoryId,
        brandId: query.brandId,
      }),
    ]);

    const ids = rows.map((r) => r.id);
    const images = await this.repo.primaryImages(ids);
    const imageByProduct = new Map<string, string>();
    for (const img of images) if (!imageByProduct.has(img.productId)) imageByProduct.set(img.productId, img.url);

    const data = await Promise.all(
      rows.map(async (r) => {
        const hasPricing = Number(r.basePrice) > 0;
        let health = computeHealth({
          hasImages: imageByProduct.has(r.id),
          hasSeo: true,
          hasDescription: true,
          hasVariants: true,
          hasPricing,
        });
        try {
          const readiness = await this.qualityService.evaluate(r.id);
          health = { score: readiness.overallScore, breakdown: health.breakdown };
        } catch {
          // keep fallback health
        }
        return {
          id: r.id,
          name: r.name,
          slug: r.slug,
          status: r.status as never,
          isActive: r.isActive,
          basePrice: r.basePrice,
          imageUrl: imageByProduct.get(r.id) ?? null,
          brandName: r.brandName ?? null,
          updatedAt: r.updatedAt.toISOString(),
          health,
        };
      }),
    );

    const total = countRow?.count ?? 0;
    return {
      data,
      meta: { page, limit, total, hasMore: offset + data.length < total },
    };
  }

  async upsertDraft(productId: string, step: string, data: Record<string, unknown>, adminUserId?: string) {
    await this.catalog.getProduct(productId);
    if (step === 'basic' || step === 'seo') {
      await this.syncCatalogFromWizard(productId, data, step);
    }
    return this.repo.upsertDraft(productId, step, data, adminUserId);
  }

  async getDraft(productId: string, step: string) {
    const [draft] = await this.repo.getDraft(productId, step);
    return draft ?? null;
  }

  /** Create draft product with default variant + inventory so readiness can progress. */
  async createDraftProduct(data: Record<string, unknown>, adminUserId?: string) {
    const { initialStock, ...rest } = data;
    const patch: Record<string, unknown> = {
      ...rest,
      isActive: false,
      status: 'draft',
      createdBy: adminUserId ?? null,
    };
    const p = await this.catalog.createProduct(patch);
    if (!p?.id) return p;
    await this.repo.ensureDefaultVariantAndInventory(p.id, {
      price: rest.basePrice,
      compareAtPrice: rest.compareAtPrice,
      initialStock: typeof initialStock === 'number' ? initialStock : Number(initialStock) || 0,
    });
    await this.repo.upsertDraft(p.id, 'basic', rest, adminUserId);
    return p;
  }

  /** Backfill default variant/inventory for older drafts missing them. */
  async ensureProductSkeleton(productId: string) {
    const product = await this.catalog.getProduct(productId);
    return this.repo.ensureDefaultVariantAndInventory(productId, {
      price: product.basePrice,
      compareAtPrice: product.compareAtPrice,
    });
  }

  private async syncCatalogFromWizard(productId: string, data: Record<string, unknown>, step: string) {
    await this.repo.ensureDefaultVariantAndInventory(productId, {
      price: data.basePrice,
      compareAtPrice: data.compareAtPrice,
    });

    const patch: Record<string, unknown> = {};
    if (step === 'basic') {
      for (const key of [
        'name',
        'description',
        'shortDescription',
        'categoryId',
        'subcategoryId',
        'brandId',
        'basePrice',
        'compareAtPrice',
        'hsnCode',
        'gstRate',
        'isFeatured',
        'metaTitle',
        'metaDescription',
        'ageMin',
        'ageMax',
      ] as const) {
        if (data[key] !== undefined) patch[key] = data[key];
      }
    } else if (step === 'seo') {
      if (data.metaTitle !== undefined) patch.metaTitle = data.metaTitle;
      if (data.metaDescription !== undefined) patch.metaDescription = data.metaDescription;
      if (data.canonicalUrl !== undefined) patch.canonicalUrl = data.canonicalUrl;
      if (data.ogImageUrl !== undefined) patch.ogImageUrl = data.ogImageUrl;
    }

    if (Object.keys(patch).length) {
      await this.catalog.updateProduct(productId, patch);
    }

    if (step === 'basic' && (data.basePrice !== undefined || data.compareAtPrice !== undefined)) {
      await this.repo.updateDefaultVariantPricing(productId, {
        price: data.basePrice,
        compareAtPrice: data.compareAtPrice,
      });
    }
  }

  getClassifications(productId: string) {
    return this.repo.getClassifications(productId);
  }

  async setClassifications(productId: string, items: Array<{ dimensionType: string; dimensionId: string }>) {
    await this.catalog.getProduct(productId);
    return this.repo.setClassifications(productId, items);
  }

  listCategoryAttributeDefinitions(categoryId: string) {
    return this.repo.listCategoryAttributeDefinitions(categoryId);
  }

  upsertCategoryAttributeDefinition(input: {
    categoryId: string;
    attributeId: string;
    required?: boolean;
    unit?: string | null;
    dataType?: string;
    validation?: Record<string, unknown>;
    filterable?: boolean;
    sortable?: boolean;
    searchWeight?: number;
    sortOrder?: number;
  }) {
    return this.repo.upsertCategoryAttributeDefinition({
      categoryId: input.categoryId,
      attributeId: input.attributeId,
      required: input.required ?? false,
      unit: input.unit ?? null,
      dataType: input.dataType ?? 'text',
      validation: input.validation ?? {},
      filterable: input.filterable ?? true,
      sortable: input.sortable ?? false,
      searchWeight: input.searchWeight ?? 0,
      sortOrder: input.sortOrder ?? 0,
    } as never);
  }

  deleteCategoryAttributeDefinition(id: string) {
    return this.repo.deleteCategoryAttributeDefinition(id);
  }

  listProductOptions(productId: string) {
    return this.repo.listProductOptions(productId);
  }

  async upsertProductOption(productId: string, input: { code: string; name: string; sortOrder?: number }) {
    await this.catalog.getProduct(productId);
    return this.repo.upsertProductOption(productId, input);
  }

  listOptionValues(optionId: string) {
    return this.repo.listOptionValues(optionId);
  }

  upsertOptionValue(optionId: string, input: { value: string; sortOrder?: number }) {
    return this.repo.upsertOptionValue(optionId, input);
  }

  async generateVariants(productId: string) {
    await this.catalog.getProduct(productId);
    return this.repo.generateVariantsFromOptions(productId);
  }

  async setProductImages(productId: string, items: Array<{ url: string; alt?: string | null; variantId?: string | null }>) {
    await this.catalog.getProduct(productId);
    const normalized = items.map((i, idx) => ({
      url: i.url,
      alt: i.alt ?? null,
      variantId: i.variantId ?? null,
      sortOrder: idx,
    }));
    return this.repo.replaceProductImages(productId, normalized);
  }

  submitForApproval(productId: string, ctx: GovernanceContext) {
    return this.workflow.submitForApproval(productId, ctx);
  }

  approve(productId: string, ctx: GovernanceContext, notes?: string) {
    return this.workflow.approve(productId, ctx, notes);
  }

  requestChanges(productId: string, ctx: GovernanceContext, notes: string) {
    return this.workflow.requestChanges(productId, ctx, notes);
  }

  reject(productId: string, ctx: GovernanceContext, reason: string) {
    return this.workflow.reject(productId, ctx, reason);
  }

  publish(productId: string, ctx: GovernanceContext) {
    return this.publishing.publishNow(productId, ctx);
  }

  unpublish(productId: string, ctx: GovernanceContext) {
    return this.publishing.unpublish(productId, ctx);
  }

  restore(productId: string, ctx: GovernanceContext) {
    return this.publishing.restore(productId, ctx);
  }

  softDelete(productId: string, ctx: GovernanceContext) {
    return this.publishing.softDelete(productId, ctx);
  }

  schedulePublish(productId: string, publishAt: string, ctx: GovernanceContext, unpublishAt?: string) {
    return this.publishing.schedulePublish(productId, publishAt, ctx, unpublishAt);
  }

  archive(productId: string, ctx: GovernanceContext) {
    return this.workflow.archive(productId, ctx);
  }

  approvalQueue(page?: number, limit?: number) {
    return this.workflow.approvalQueue(page, limit);
  }

  bulkApproval(productIds: string[], action: 'approve' | 'reject', ctx: GovernanceContext, notes?: string) {
    return this.workflow.bulkApproval(productIds, action, ctx, notes);
  }

  publishingQueue() {
    return this.publishing.publishingQueue();
  }

  previewToken(productId: string, adminUserId: string) {
    return this.publishing.previewToken(productId, adminUserId);
  }

  evaluateQuality(productId: string): Promise<ProductReadiness> {
    return this.qualityService.evaluate(productId);
  }

  completeness(productId: string) {
    return this.qualityService.evaluate(productId).then((r) => ({
      score: r.overallScore,
      breakdown: Object.fromEntries(r.checklist.map((c) => [c.key, c.status === 'ok'])),
      readiness: r,
    }));
  }

  readinessDashboard() {
    return this.qualityService.readinessDashboard();
  }

  listVersions(productId: string, page?: number, limit?: number) {
    return this.versions.list(productId, page, limit);
  }

  getVersion(productId: string, versionId: string) {
    return this.versions.get(productId, versionId);
  }

  async compareVersions(productId: string, fromId: string, toId: string) {
    const from = await this.versions.get(productId, fromId);
    const to = await this.versions.get(productId, toId);
    if (!from || !to) throw new NotFoundException('Version not found');
    return this.versions.compare(from.snapshot as Record<string, unknown>, to.snapshot as Record<string, unknown>);
  }

  restoreVersion(productId: string, versionId: string, ctx: GovernanceContext) {
    return this.versions.restore(productId, versionId, ctx);
  }

  productActivity(productId: string, limit?: number) {
    return this.activity.forProduct(productId, limit);
  }

  startBulk(operation: BulkOperationType, productIds: string[], params: Record<string, unknown>, ctx: GovernanceContext) {
    return this.bulk.start(operation, productIds, params, ctx);
  }

  getBulkOperation(id: string) {
    return this.bulk.get(id);
  }

  bulkReport(id: string) {
    return this.bulk.reportCsv(id);
  }

  adminNotificationsList(adminUserId: string) {
    return this.adminNotifications.listForAdmin(adminUserId);
  }

  workflowHistory(productId: string) {
    return this.workflow.workflowHistory(productId);
  }

  async validateStep(step: string, data: Record<string, unknown>) {
    if (!step) throw new BadRequestException('Invalid step');
    if (typeof data !== 'object' || data == null) throw new BadRequestException('Invalid data');
    return { ok: true };
  }

  analyticsDashboard(query: Record<string, unknown>) {
    return this.analytics.getDashboard(query);
  }

  analyticsLeaderboard(type: LeaderboardType, query: Record<string, unknown>) {
    return this.analytics.getLeaderboard(type, query);
  }

  productAnalytics(productId: string, query: Record<string, unknown>) {
    return this.analytics.getProductAnalytics(productId, query);
  }

  listRelationships(productId: string, type?: string) {
    return this.relationships.list(productId, type);
  }

  createRelationship(productId: string, body: Parameters<ProductRelationshipService['create']>[1], ctx: GovernanceContext) {
    return this.relationships.create(productId, body, ctx);
  }

  updateRelationship(id: string, body: Parameters<ProductRelationshipService['update']>[1], ctx: GovernanceContext) {
    return this.relationships.update(id, body, ctx);
  }

  deleteRelationship(id: string, ctx: GovernanceContext) {
    return this.relationships.remove(id, ctx);
  }

  listRelationshipRules() {
    return this.relationships.listRules();
  }

  upsertRelationshipRule(body: Parameters<ProductRelationshipService['upsertRule']>[0]) {
    return this.relationships.upsertRule(body);
  }

  deleteRelationshipRule(id: string) {
    return this.relationships.deleteRule(id);
  }

  regenerateRelationships(productId: string) {
    return this.relationships.regenerateForProduct(productId);
  }

  regenerateAllRelationships() {
    return this.relationships.regenerateAll();
  }

  startImport(content: string, format: 'csv' | 'xlsx' | 'json', ctx: GovernanceContext) {
    return this.importExport.startImport(content, format, ctx);
  }

  mapImport(jobId: string, mapping: Record<string, string>) {
    return this.importExport.setColumnMapping(jobId, mapping);
  }

  previewImport(jobId: string) {
    return this.importExport.preview(jobId);
  }

  executeImport(jobId: string, ctx: GovernanceContext) {
    return this.importExport.enqueueImport(jobId, ctx);
  }

  getImportExportJob(id: string) {
    return this.importExport.getJob(id);
  }

  listImportExportJobs(createdBy?: string) {
    return this.importExport.listJobs(createdBy);
  }

  startExport(filters: Record<string, unknown>, productIds: string[] | undefined, ctx: GovernanceContext) {
    return this.importExport.startExport(filters, productIds, ctx);
  }

  exportTemplate() {
    return this.importExport.getTemplate();
  }

  exportCsv(jobId: string) {
    return this.importExport.getExportCsv(jobId);
  }

  validateProduct(productId: string, canOverride = false) {
    return this.validation.validate(productId, canOverride);
  }

  validationDashboard() {
    return this.validation.validationDashboard();
  }
}
