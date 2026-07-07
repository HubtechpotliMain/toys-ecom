import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PlmGovernanceRepository } from './plm-governance.repository';
import type { GovernanceContext } from './governance.types';
import { AuditService } from '../../audit/audit.service';

@Injectable()
export class ProductVersionService {
  constructor(
    private readonly repo: PlmGovernanceRepository,
    private readonly audit: AuditService,
  ) {}

  async snapshot(productId: string, ctx: GovernanceContext, summary: string, reason?: string) {
    const data = await this.repo.buildProductSnapshot(productId);
    if (!data) return null;
    const [row] = await this.repo.getNextVersionNumber(productId);
    const max = row?.max ?? 0;
    const [version] = await this.repo.createVersion({
      productId,
      versionNumber: (max ?? 0) + 1,
      snapshot: data as never,
      changeSummary: summary,
      reason: reason ?? null,
      createdBy: ctx.adminUserId,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
    });
    await this.audit.log({
      adminUserId: ctx.adminUserId,
      action: 'product.version_created',
      entityType: 'product',
      entityId: productId,
      newValues: { versionNumber: version?.versionNumber, summary },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return version;
  }

  list(productId: string, page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    return this.repo.listVersions(productId, limit, offset);
  }

  async get(productId: string, versionId: string) {
    const [row] = await this.repo.getVersion(productId, versionId);
    return row ?? null;
  }

  compare(fromSnapshot: Record<string, unknown>, toSnapshot: Record<string, unknown>) {
    const fromProduct = (fromSnapshot.product ?? {}) as Record<string, unknown>;
    const toProduct = (toSnapshot.product ?? {}) as Record<string, unknown>;
    const fields = ['name', 'slug', 'description', 'shortDescription', 'metaTitle', 'metaDescription', 'status', 'basePrice'];
    const changes: Array<{ field: string; from: unknown; to: unknown }> = [];
    for (const field of fields) {
      if (fromProduct[field] !== toProduct[field]) {
        changes.push({ field, from: fromProduct[field], to: toProduct[field] });
      }
    }
    return { changes, variantCountDelta: ((toSnapshot.variants as unknown[])?.length ?? 0) - ((fromSnapshot.variants as unknown[])?.length ?? 0) };
  }

  async restore(productId: string, versionId: string, ctx: GovernanceContext) {
    const [version] = await this.repo.getVersion(productId, versionId);
    if (!version) throw new NotFoundException('Version not found');
    const snap = version.snapshot as { product?: Record<string, unknown> };
    const p = snap.product ?? {};
    const allowed = ['name', 'description', 'shortDescription', 'metaTitle', 'metaDescription', 'canonicalUrl', 'ogImageUrl'];
    const patch: Record<string, unknown> = {};
    for (const key of allowed) {
      if (p[key] !== undefined) patch[key] = p[key];
    }
    const [updated] = await this.repo.updateProduct(productId, patch as never);
    await this.snapshot(productId, ctx, `Restored from version ${version.versionNumber}`, 'restore');
    return updated;
  }
}
