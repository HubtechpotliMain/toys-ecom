import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { isUniqueViolation } from '@repo/database';
import { slugify } from '@repo/utils';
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
import { MediaResolverService } from '../pim/media-resolver.service';
import { RbacService } from '../rbac/rbac.service';
import { buildLifecycleGuidance, type LifecycleStatus, type WizardStep } from './governance/lifecycle-guidance';
import {
  type FieldErrors,
  ProductValidationError,
  sanitizeWizardProductData,
  translateProductWriteError,
} from './product-write.utils';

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

const asBadRequest = translateProductWriteError;

@Injectable()
export class PlmService {
  private readonly logger = new Logger(PlmService.name);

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
    private readonly mediaResolver: MediaResolverService,
    private readonly rbac: RbacService,
  ) {}

  /**
   * "What do I click next?" for one product and one admin. Every rule comes
   * from the services the publish endpoint itself calls (quality, validation,
   * thresholds, RBAC); the UI only renders this.
   */
  async lifecycle(productId: string, adminUserId: string, adminRole?: string) {
    const product = await this.catalog.requireProductRow(productId);
    const [thresholds, readiness, validation, draftSteps, isSuper] = await Promise.all([
      this.qualityService.getPublishThresholds(),
      this.qualityService.evaluate(productId),
      this.validation.validate(productId, false),
      this.repo.listDraftSteps(productId),
      adminRole === 'super_admin' ? Promise.resolve(true) : this.rbac.isSuperAdmin(adminUserId),
    ]);
    const owned = isSuper ? null : await this.rbac.getAdminPermissions(adminUserId);
    const has = (p: string) => isSuper || (owned?.includes(p) ?? false);

    const okKeys = new Set(validation.checklist.filter((c) => c.status === 'ok').map((c) => c.key));
    const stepDone: Array<[WizardStep, boolean]> = [
      ['basic', okKeys.has('name') && okKeys.has('category')],
      ['media', okKeys.has('images')],
      ['attributes', draftSteps.some((d) => d.step === 'attributes')],
      ['variants', okKeys.has('variants')],
      ['pricing', okKeys.has('pricing')],
      ['inventory', okKeys.has('inventory')],
      ['content', okKeys.has('faqs') || okKeys.has('learning_benefits') || draftSteps.some((d) => d.step === 'content')],
      ['specifications', okKeys.has('specifications')],
      ['compliance', okKeys.has('safety') || okKeys.has('return_policy') || draftSteps.some((d) => d.step === 'compliance')],
      ['gifting', okKeys.has('gift_info')],
      ['seo', okKeys.has('seo')],
      ['discovery', okKeys.has('age')],
      ['preview', draftSteps.some((d) => d.step === 'preview')],
      ['review', ['pending_approval', 'approved', 'scheduled', 'published'].includes(product.status)],
      ['approval', product.status === 'published'],
    ];

    return buildLifecycleGuidance({
      status: product.status as LifecycleStatus,
      thresholds,
      readiness: { publishReadyPercent: readiness.publishReadyPercent, overallScore: readiness.overallScore },
      checks: validation.checklist.map((c) => ({ key: c.key, label: c.label, severity: c.severity, status: c.status, suggestion: c.suggestion })),
      permissions: {
        write: has('plm:write'),
        approve: has('plm:approve'),
        publish: has('plm:publish'),
        override: has('plm:override'),
        isCreator: product.createdBy === adminUserId,
      },
      completedSteps: stepDone.filter(([, ok]) => ok).map(([s]) => s),
      totalSteps: stepDone.length,
      hasUnpublishedChanges: product.unpublishedChanges ?? false,
    });
  }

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
        collectionId: query.collectionId,
        tag: query.tag,
        visibility: query.visibility,
        limit,
        offset,
      }),
      this.repo.countForSearch({
        q: query.q,
        status: query.status,
        categoryId: query.categoryId,
        brandId: query.brandId,
        collectionId: query.collectionId,
        tag: query.tag,
        visibility: query.visibility,
      }),
    ]);

    const ids = rows.map((r) => r.id);
    const mediaByProduct = await this.mediaResolver.resolveMedia(ids);
    const imageByProduct = new Map<string, string>();
    for (const [id, media] of mediaByProduct) {
      if (media.thumbnail) imageByProduct.set(id, media.thumbnail);
    }

    const data = await Promise.all(
      rows.map(async (r) => {
        const hasPricing = Number(r.basePrice) > 0;
        // Fast inline health — no extra DB calls per product
        const hasImage = imageByProduct.has(r.id);
        const missingCount = [!hasImage, !hasPricing].filter(Boolean).length;
        const score = Math.max(10, Math.round(((2 - missingCount) / 2) * 100));
        const health = computeHealth({
          hasImages: hasImage,
          hasSeo: true,
          hasDescription: true,
          hasVariants: true,
          hasPricing,
        });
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
          health: { ...health, score },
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
    const started = Date.now();
    // CRITICAL: never call catalog.getProduct() here — that builds the public PDP,
    // increments view counts, and can exhaust the DB pool / exceed request timeout → 502.
    await this.catalog.requireProductRow(productId);
    if (step === 'basic' || step === 'seo') {
      await this.syncCatalogFromWizard(productId, data, step);
    }
    const draft = await this.repo.upsertDraft(productId, step, data, adminUserId);
    console.log(
      JSON.stringify({
        msg: 'plm.upsertDraft',
        productId,
        step,
        durationMs: Date.now() - started,
        status: 'ok',
      }),
    );
    return draft;
  }

  async getDraft(productId: string, step: string) {
    const [draft] = await this.repo.getDraft(productId, step);
    return draft ?? null;
  }

  /**
   * A subcategory must belong to the category the product is filed under.
   * The wizard clears a stale subcategory client-side when the category
   * changes, but only once the new subcategory list has loaded — a save fired
   * in that window (or any non-wizard client) would otherwise persist a
   * subcategory from a different category.
   */
  private async assertSubcategoryBelongsToCategory(
    subcategoryId: unknown,
    categoryId: unknown,
  ): Promise<void> {
    if (typeof subcategoryId !== 'string' || !subcategoryId) return;
    const sub = await this.repo.findSubcategoryCategory(subcategoryId);
    if (!sub) {
      throw new ProductValidationError('The selected subcategory no longer exists', {
        subcategoryId: 'The selected subcategory no longer exists. Please select a subcategory again.',
      });
    }
    if (typeof categoryId === 'string' && categoryId && sub.categoryId !== categoryId) {
      throw new ProductValidationError('Subcategory does not belong to the selected category', {
        subcategoryId: 'This subcategory belongs to a different category. Please pick a subcategory again.',
      });
    }
  }

  /**
   * Create a draft product with its default variant + inventory row so
   * readiness can progress.
   *
   * Idempotent on slug for the creating admin: if the same admin already owns
   * an unpublished draft with this slug (a double click, a retried request, a
   * refresh straight after "Create draft"), that draft is updated with the new
   * values and returned instead of a second product being inserted. Any other
   * slug owner is a clean 409 — the partial unique index uq_products_slug is
   * the final guard against two concurrent inserts.
   */
  async createDraftProduct(data: Record<string, unknown>, adminUserId?: string) {
    const { initialStock, ...rest } = data;
    const sanitized = sanitizeWizardProductData(rest);

    const missing: FieldErrors = {};
    if (!sanitized.name) missing.name = 'Product name is required';
    if (!sanitized.categoryId) missing.categoryId = 'Category is required';
    if (sanitized.basePrice == null) missing.basePrice = 'Selling price is required';
    if (Object.keys(missing).length) {
      throw new ProductValidationError('Name, category and selling price are required', missing);
    }
    await this.assertSubcategoryBelongsToCategory(sanitized.subcategoryId, sanitized.categoryId);

    const slug = (typeof sanitized.slug === 'string' && sanitized.slug) || slugify(String(sanitized.name));
    const stock = typeof initialStock === 'number' ? initialStock : Number(initialStock) || 0;

    const reused = await this.reuseOwnDraftBySlug(slug, rest, sanitized, adminUserId);
    if (reused) return reused;

    try {
      const { product } = await this.repo.createDraftProductAtomic(
        {
          ...sanitized,
          slug,
          isActive: false,
          status: 'draft',
          createdBy: adminUserId ?? null,
        } as never,
        { initialStock: Math.max(0, Math.floor(stock)), draftData: { ...rest, ...sanitized, slug }, adminUserId },
      );
      this.catalog.notifyProductCreated(product.id);
      this.logger.log(JSON.stringify({ msg: 'plm.createDraftProduct', productId: product.id, slug, status: 'created' }));
      return product;
    } catch (err) {
      // Lost a slug race against our own concurrent request → reuse that row.
      if (isUniqueViolation(err)) {
        const raced = await this.reuseOwnDraftBySlug(slug, rest, sanitized, adminUserId);
        if (raced) return raced;
      }
      translateProductWriteError(err, 'Could not create draft product');
    }
  }

  private async reuseOwnDraftBySlug(
    slug: string,
    rawData: Record<string, unknown>,
    sanitized: Record<string, unknown>,
    adminUserId?: string,
  ) {
    const existing = await this.repo.findLiveProductBySlug(slug);
    if (!existing) return null;
    const ownDraft = existing.status === 'draft' && Boolean(adminUserId) && existing.createdBy === adminUserId;
    if (!ownDraft) {
      throw new ConflictException({
        message: `A product with the slug "${existing.slug}" already exists ("${existing.name}"). Choose a different slug or open the existing product.`,
        error: 'PRODUCT_CONFLICT',
        details: [{ field: 'slug', message: 'This slug is already in use.' }],
        fieldErrors: { slug: 'This slug is already in use.' },
        meta: { existingProductId: existing.id, existingStatus: existing.status },
      });
    }
    // Latest submission wins: sync the new values onto the draft we already own.
    await this.upsertDraft(existing.id, 'basic', { ...rawData, ...sanitized, slug }, adminUserId);
    const row = await this.catalog.requireProductRow(existing.id);
    this.logger.log(JSON.stringify({ msg: 'plm.createDraftProduct', productId: existing.id, slug, status: 'reused' }));
    return { ...row, reused: true as const };
  }

  /** Backfill default variant/inventory for older drafts missing them. */
  async ensureProductSkeleton(productId: string) {
    try {
      const product = await this.catalog.requireProductRow(productId);
      return await this.repo.ensureDefaultVariantAndInventory(productId, {
        price: product.basePrice,
        compareAtPrice: product.compareAtPrice,
      });
    } catch (err) {
      asBadRequest(err, 'Could not prepare product variants');
    }
  }

  private async syncCatalogFromWizard(productId: string, data: Record<string, unknown>, step: string) {
    try {
      const sanitized = sanitizeWizardProductData(data);
      if (step === 'basic' && sanitized.subcategoryId) {
        const current = await this.catalog.requireProductRow(productId);
        await this.assertSubcategoryBelongsToCategory(
          sanitized.subcategoryId,
          sanitized.categoryId ?? current.categoryId,
        );
      }
      await this.repo.ensureDefaultVariantAndInventory(productId, {
        price: sanitized.basePrice ?? data.basePrice,
        compareAtPrice: sanitized.compareAtPrice ?? data.compareAtPrice,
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
          if (sanitized[key] !== undefined) patch[key] = sanitized[key];
        }
      } else if (step === 'seo') {
        for (const key of ['metaTitle', 'metaDescription', 'canonicalUrl', 'ogImageUrl'] as const) {
          if (sanitized[key] !== undefined) patch[key] = sanitized[key];
        }
      }

      if (Object.keys(patch).length) {
        await this.catalog.updateProduct(productId, patch);
      }

      if (step === 'basic' && (sanitized.basePrice !== undefined || sanitized.compareAtPrice !== undefined)) {
        await this.repo.updateDefaultVariantPricing(productId, {
          price: sanitized.basePrice,
          compareAtPrice: sanitized.compareAtPrice,
        });
      }
    } catch (err) {
      asBadRequest(err, 'Could not save product details');
    }
  }

  getClassifications(productId: string) {
    return this.repo.getClassifications(productId);
  }

  async setClassifications(productId: string, items: Array<{ dimensionType: string; dimensionId: string }>) {
    await this.catalog.requireProductRow(productId);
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
    await this.catalog.requireProductRow(productId);
    return this.repo.upsertProductOption(productId, input);
  }

  listOptionValues(optionId: string) {
    return this.repo.listOptionValues(optionId);
  }

  upsertOptionValue(optionId: string, input: { value: string; sortOrder?: number }) {
    return this.repo.upsertOptionValue(optionId, input);
  }

  async renameOptionValue(valueId: string, newValue: string) {
    try {
      const res = await this.repo.renameOptionValue(valueId, newValue);
      if (!res) throw new NotFoundException('Option value not found');
      return res;
    } catch (err) {
      if (err instanceof Error && err.message === 'OPTION_VALUE_DUPLICATE') {
        throw new ConflictException('That value already exists.');
      }
      throw err;
    }
  }

  async removeOptionValue(valueId: string) {
    return this.repo.removeOptionValueSafely(valueId);
  }

  listVariantsLifecycle(productId: string) {
    return this.repo.listVariantsLifecycle(productId);
  }

  async applyVariantConfig(
    productId: string,
    body: {
      renames?: Array<{ valueId: string; newValue: string }>;
      adds?: Array<{ optionId: string; value: string; sortOrder?: number }>;
      removes?: Array<{ valueId: string }>;
      createMissing?: boolean;
    },
  ) {
    await this.catalog.requireProductRow(productId);
    try {
      return await this.repo.applyVariantConfig(productId, body);
    } catch (err) {
      if (err instanceof Error && err.message === 'OPTION_VALUE_DUPLICATE') {
        throw new ConflictException('That value already exists.');
      }
      throw err;
    }
  }

  async generateVariants(productId: string) {
    await this.catalog.requireProductRow(productId);
    return this.repo.generateVariantsFromOptions(productId);
  }

  async setProductImages(productId: string, items: Array<{ url: string; alt?: string | null; variantId?: string | null }>) {
    await this.catalog.requireProductRow(productId);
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

  async publish(productId: string, ctx: GovernanceContext) {
    const result = await this.publishing.publishNow(productId, ctx);
    await this.repo.promoteNewVariantsOnPublish(productId);
    return result;
  }

  async publishChanges(productId: string, ctx: GovernanceContext) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    if (product.status !== 'published') {
      throw new BadRequestException('Product is not published. Use the Publish action instead.');
    }
    if (!product.unpublishedChanges) {
      return product; // nothing to do, idempotent
    }
    // Re-use the same validation + side-effects as a fresh publish.
    const result = await this.publishing.publishNow(productId, ctx);
    await this.repo.promoteNewVariantsOnPublish(productId);
    return result;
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
