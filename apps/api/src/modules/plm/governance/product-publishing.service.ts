import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { createHmac, randomBytes } from 'node:crypto';
import type { GovernanceContext } from './governance.types';
import { PlmGovernanceRepository } from './plm-governance.repository';
import { ProductValidationService } from '../intelligence/product-validation.service';
import { ProductQualityService } from './product-quality.service';
import { ProductVersionService } from './product-version.service';
import { AdminNotificationService } from './admin-notification.service';
import { AuditService } from '../../audit/audit.service';
import { CatalogService } from '../../catalog/catalog.service';
import { AppConfigService } from '../../../config/config.service';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { buildLifecycleGuidance, type LifecycleStatus } from './lifecycle-guidance';

@Injectable()
export class ProductPublishingService implements OnModuleInit {
  private readonly logger = new Logger(ProductPublishingService.name);

  constructor(
    private readonly repo: PlmGovernanceRepository,
    private readonly quality: ProductQualityService,
    private readonly validation: ProductValidationService,
    private readonly versions: ProductVersionService,
    private readonly notifications: AdminNotificationService,
    private readonly audit: AuditService,
    private readonly catalog: CatalogService,
    private readonly config: AppConfigService,
    private readonly queue: QueueService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'ProductPublishingService', () => {
      this.queue.registerWorker(QUEUE_NAMES.PUBLISH_SCHEDULER, async () => {
        await this.processDueSchedules();
      });
      if (this.queue.enabled) {
        void this.queue.addJob(QUEUE_NAMES.PUBLISH_SCHEDULER, 'tick', {}, { repeat: { every: 60_000 } });
      }
    });
  }

  private async validatePublish(productId: string, ctx: GovernanceContext) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const thresholds = await this.quality.getPublishThresholds();
    const readiness = await this.quality.evaluate(productId);
    const validation = await this.validation.validate(productId, ctx.override);

    if (!ctx.override) {
      // One structured answer listing EVERY unmet gate, so the operator is
      // never told only "must be approved" while images/price/stock are also
      // missing. Same rules as before; the message is the only thing that
      // changed. Approval is reported as the sole blocker only when it is.
      const guidance = buildLifecycleGuidance({
        status: product.status as LifecycleStatus,
        thresholds,
        readiness: { publishReadyPercent: readiness.publishReadyPercent, overallScore: readiness.overallScore },
        checks: validation.checklist.map((c) => ({ key: c.key, label: c.label, severity: c.severity, status: c.status, suggestion: c.suggestion })),
        permissions: { write: true, approve: true, publish: true, override: false, isCreator: false },
        completedSteps: [],
        totalSteps: 15,
      });
      // `published` counts as past the approval gate: the product cleared it
      // when it first went live, and the workflow has no "re-approval" status
      // to move it back to. Omitting it made `publishChanges` — the only way to
      // push a price/MRP correction live — fail with "Approval is required
      // first" on every already-published product.
      const approvalMissing =
        thresholds.requireApproval && !['approved', 'scheduled', 'published'].includes(product.status);
      const [dup] = await this.repo.findProductBySlug(product.slug, productId);
      const dataBlocked = validation.publishBlocked || !guidance.gates.completeness.ok || !guidance.gates.quality.ok || Boolean(dup);
      if (approvalMissing || dataBlocked) {
        const missing = [
          ...guidance.blockers.map((x) => x.label),
          ...(dup ? ['Duplicate slug'] : []),
          ...(!guidance.gates.completeness.ok ? [`Completeness ${guidance.gates.completeness.value}% (minimum ${guidance.gates.completeness.min}%)`] : []),
          ...(!guidance.gates.quality.ok ? [`Quality score ${guidance.gates.quality.value}% (minimum ${guidance.gates.quality.min}%)`] : []),
        ];
        const message = dataBlocked
          ? `Product cannot be published yet. Missing: ${missing.join('; ')}.${approvalMissing ? ' Approval is also required.' : ''}`
          : 'Product is ready for publishing. Approval is required first.';
        throw new BadRequestException({
          message,
          error: 'PUBLISH_BLOCKED',
          blockers: guidance.blockers,
          warnings: guidance.warnings,
          gates: guidance.gates,
          approvalRequired: approvalMissing,
          nextAction: approvalMissing && !dataBlocked
            ? { code: 'approve', label: 'Approve Product', step: 'approval' }
            : guidance.nextAction,
          criticalFailures: validation.criticalFailures,
        });
      }
    }
    return { product, readiness };
  }

  async publishNow(productId: string, ctx: GovernanceContext) {
    const { product } = await this.validatePublish(productId, ctx);
    const from = product.status;
    const [updated] = await this.repo.updateProduct(productId, {
      status: 'published',
      isActive: true,
      publishedAt: new Date(),
      unpublishedChanges: false,
    } as never);
    await this.repo.createWorkflowEvent({
      productId,
      fromStatus: from,
      toStatus: 'published',
      action: 'publish',
      actorId: ctx.adminUserId,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
    });
    await this.audit.log({
      adminUserId: ctx.adminUserId,
      action: 'product.publish',
      entityType: 'product',
      entityId: productId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    await this.versions.snapshot(productId, ctx, 'Published product');
    await this.catalog.updateProduct(productId, { isActive: true });
    await this.notifications.notifyPermissionHolders('plm:publish', {
      type: 'published',
      title: 'Product published',
      message: `"${updated?.name}" is now live`,
      linkUrl: `/products/${productId}`,
    });
    return updated;
  }

  async unpublish(productId: string, ctx: GovernanceContext) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    if (product.status !== 'published') throw new BadRequestException('Product is not published');
    const [updated] = await this.repo.updateProduct(productId, { status: 'approved', isActive: false } as never);
    await this.repo.createWorkflowEvent({
      productId,
      fromStatus: 'published',
      toStatus: 'approved',
      action: 'unpublish',
      actorId: ctx.adminUserId,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
    });
    await this.catalog.updateProduct(productId, { isActive: false });
    await this.versions.snapshot(productId, ctx, 'Unpublished product');
    return updated;
  }

  async restore(productId: string, ctx: GovernanceContext) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    if (product.status !== 'archived') throw new BadRequestException('Product is not archived');
    const [updated] = await this.repo.updateProduct(productId, {
      status: 'draft',
      archivedAt: null,
      isActive: false,
    } as never);
    await this.repo.createWorkflowEvent({
      productId,
      fromStatus: 'archived',
      toStatus: 'draft',
      action: 'restore',
      actorId: ctx.adminUserId,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
    });
    await this.versions.snapshot(productId, ctx, 'Restored from archive');
    return updated;
  }

  async softDelete(productId: string, ctx: GovernanceContext) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const [updated] = await this.repo.softDeleteProduct(productId);
    await this.audit.log({
      adminUserId: ctx.adminUserId,
      action: 'product.delete',
      entityType: 'product',
      entityId: productId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    await this.versions.snapshot(productId, ctx, 'Soft deleted');
    return updated;
  }

  async schedulePublish(productId: string, publishAt: string, ctx: GovernanceContext, unpublishAt?: string) {
    await this.validatePublish(productId, ctx);
    const at = new Date(publishAt);
    if (Number.isNaN(at.getTime()) || at <= new Date()) {
      throw new BadRequestException('publishAt must be a future date');
    }
    const [schedule] = await this.repo.createPublishSchedule({
      productId,
      action: 'publish',
      scheduledAt: at,
      status: 'pending',
      createdBy: ctx.adminUserId,
    });
    const patch: Record<string, unknown> = { status: 'scheduled', scheduledPublishAt: at };
    if (unpublishAt) patch['scheduledUnpublishAt'] = new Date(unpublishAt);
    await this.repo.updateProduct(productId, patch as never);
    await this.repo.createWorkflowEvent({
      productId,
      fromStatus: 'approved',
      toStatus: 'scheduled',
      action: 'schedule_publish',
      notes: publishAt,
      actorId: ctx.adminUserId,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
    });
    return schedule;
  }

  async processDueSchedules() {
    const due = await this.repo.listDueSchedules(new Date());
    for (const row of due) {
      try {
        const ctx: GovernanceContext = { adminUserId: row.createdBy ?? 'system', override: true };
        if (row.action === 'publish') {
          await this.publishNow(row.productId, ctx);
        } else if (row.action === 'unpublish') {
          await this.unpublish(row.productId, ctx);
        }
        await this.repo.updatePublishSchedule(row.id, { status: 'completed', executedAt: new Date() });
      } catch (e) {
        await this.repo.updatePublishSchedule(row.id, {
          status: 'failed',
          errorMessage: e instanceof Error ? e.message : 'Failed',
        });
      }
    }
  }

  publishingQueue() {
    return this.repo.listPublishSchedules(undefined, 100);
  }

  previewToken(productId: string, adminUserId: string) {
    const exp = Date.now() + 30 * 60 * 1000;
    const nonce = randomBytes(8).toString('hex');
    const payload = `${productId}:${adminUserId}:${exp}:${nonce}`;
    const sig = createHmac('sha256', this.config.jwtAdminSecret).update(payload).digest('hex');
    return { token: Buffer.from(`${payload}:${sig}`).toString('base64url'), expiresAt: new Date(exp).toISOString() };
  }

  verifyPreviewToken(token: string, productId: string) {
    try {
      const raw = Buffer.from(token, 'base64url').toString('utf8');
      const lastColon = raw.lastIndexOf(':');
      const sig = raw.slice(lastColon + 1);
      const payload = raw.slice(0, lastColon);
      const [pid, , exp] = payload.split(':');
      if (pid !== productId) return false;
      if (Number(exp) < Date.now()) return false;
      const expected = createHmac('sha256', this.config.jwtAdminSecret).update(payload).digest('hex');
      return sig === expected;
    } catch {
      return false;
    }
  }
}
