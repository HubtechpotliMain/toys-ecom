import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { WORKFLOW_TRANSITIONS, type GovernanceContext } from './governance.types';
import { PlmGovernanceRepository } from './plm-governance.repository';
import { ProductQualityService } from './product-quality.service';
import { ProductVersionService } from './product-version.service';
import { AdminNotificationService } from './admin-notification.service';
import { AuditService } from '../../audit/audit.service';
import { RbacService } from '../../rbac/rbac.service';

@Injectable()
export class ProductWorkflowService {
  constructor(
    private readonly repo: PlmGovernanceRepository,
    private readonly quality: ProductQualityService,
    private readonly versions: ProductVersionService,
    private readonly notifications: AdminNotificationService,
    private readonly audit: AuditService,
    private readonly rbac: RbacService,
  ) {}

  private async assertTransition(productId: string, toStatus: string, ctx: GovernanceContext) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const from = product.status;
    const allowed = WORKFLOW_TRANSITIONS[from] ?? [];
    if (!allowed.includes(toStatus) && !ctx.override) {
      throw new BadRequestException(`Cannot transition from ${from} to ${toStatus}`);
    }
    return { product, from };
  }

  private async recordTransition(
    productId: string,
    from: string,
    to: string,
    action: string,
    ctx: GovernanceContext,
    notes?: string,
    patch?: Record<string, unknown>,
  ) {
    const [updated] = await this.repo.updateProduct(productId, { status: to, ...patch } as never);
    await this.repo.createWorkflowEvent({
      productId,
      fromStatus: from,
      toStatus: to,
      action,
      notes: notes ?? null,
      actorId: ctx.adminUserId,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
    });
    await this.audit.log({
      adminUserId: ctx.adminUserId,
      action: `product.${action}`,
      entityType: 'product',
      entityId: productId,
      oldValues: { status: from },
      newValues: { status: to, notes },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    await this.versions.snapshot(productId, ctx, `${action}: ${from} → ${to}`, notes);
    return updated;
  }

  async submitForApproval(productId: string, ctx: GovernanceContext) {
    const { from } = await this.assertTransition(productId, 'pending_approval', ctx);
    if (!['draft', 'changes_requested'].includes(from)) {
      throw new BadRequestException('Product must be draft or changes_requested to submit');
    }
    const readiness = await this.quality.evaluate(productId);
    if (readiness.publishReadyPercent < 60 && !ctx.override) {
      throw new BadRequestException('Product readiness too low to submit for approval');
    }
    const updated = await this.recordTransition(productId, from, 'pending_approval', 'submit_approval', ctx);
    await this.notifications.notifyPermissionHolders('plm:approve', {
      type: 'approval_required',
      title: 'Product pending approval',
      message: `Product "${updated?.name}" requires review`,
      linkUrl: `/products/${productId}`,
      metadata: { productId },
    });
    return updated;
  }

  async approve(productId: string, ctx: GovernanceContext, notes?: string) {
    const { from, product } = await this.assertTransition(productId, 'approved', ctx);
    if (from !== 'pending_approval') throw new BadRequestException('Product is not pending approval');
    if (product.createdBy === ctx.adminUserId && !ctx.override) {
      const canOverride = await this.rbac.adminHasPermissions(ctx.adminUserId, ['plm:override']);
      if (!canOverride) throw new ForbiddenException('Cannot approve your own submission — ask another admin, or use an account with plm:override');
    }
    return this.recordTransition(productId, from, 'approved', 'approve', ctx, notes, {
      approvedAt: new Date(),
      approvedBy: ctx.adminUserId,
      rejectionReason: null,
      rejectedAt: null,
      rejectedBy: null,
    });
  }

  async requestChanges(productId: string, ctx: GovernanceContext, notes: string) {
    const { from } = await this.assertTransition(productId, 'changes_requested', ctx);
    if (from !== 'pending_approval') throw new BadRequestException('Product is not pending approval');
    if (!notes?.trim()) throw new BadRequestException('Review notes are required');
    const updated = await this.recordTransition(productId, from, 'changes_requested', 'request_changes', ctx, notes);
    const [product] = await this.repo.findProduct(productId);
    if (product?.createdBy) {
      await this.notifications.notifyAdmin(product.createdBy, {
        type: 'changes_requested',
        title: 'Changes requested',
        message: notes,
        linkUrl: `/products/${productId}`,
      }).catch(() => undefined);
    }
    return updated;
  }

  async reject(productId: string, ctx: GovernanceContext, reason: string) {
    const { from } = await this.assertTransition(productId, 'draft', ctx);
    if (from !== 'pending_approval') throw new BadRequestException('Product is not pending approval');
    if (!reason?.trim()) throw new BadRequestException('Rejection reason is required');
    return this.recordTransition(productId, from, 'draft', 'reject', ctx, reason, {
      rejectedAt: new Date(),
      rejectedBy: ctx.adminUserId,
      rejectionReason: reason,
    });
  }

  async archive(productId: string, ctx: GovernanceContext) {
    const { from } = await this.assertTransition(productId, 'archived', ctx);
    if (from !== 'published' && !ctx.override) throw new BadRequestException('Only published products can be archived');
    const updated = await this.recordTransition(productId, from, 'archived', 'archive', ctx, undefined, {
      archivedAt: new Date(),
      isActive: false,
    });
    return updated;
  }

  approvalQueue(page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    return Promise.all([this.repo.listApprovalQueue(limit, offset), this.repo.countApprovalQueue()]).then(([data, [count]]) => ({
      data: data.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })),
      meta: { page, limit, total: count?.count ?? 0, hasMore: offset + data.length < (count?.count ?? 0) },
    }));
  }

  async bulkApproval(productIds: string[], action: 'approve' | 'reject', ctx: GovernanceContext, notes?: string) {
    const results = [];
    for (const id of productIds) {
      try {
        if (action === 'approve') results.push({ id, ok: true, product: await this.approve(id, ctx, notes) });
        else results.push({ id, ok: true, product: await this.reject(id, ctx, notes ?? 'Bulk rejected') });
      } catch (e) {
        results.push({ id, ok: false, error: e instanceof Error ? e.message : 'Failed' });
      }
    }
    return results;
  }

  workflowHistory(productId: string) {
    return this.repo.listWorkflowEvents(productId);
  }
}
