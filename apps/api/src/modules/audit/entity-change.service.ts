import { Injectable } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { entityChanges, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { AuditService } from './audit.service';

function parseDevice(userAgent?: string): string {
  if (!userAgent) return 'unknown';
  const ua = userAgent.toLowerCase();
  if (ua.includes('mobile')) return 'mobile';
  if (ua.includes('tablet')) return 'tablet';
  return 'desktop';
}

export function diffObjects(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Record<string, { old: unknown; new: unknown }> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changes[key] = { old: before[key], new: after[key] };
    }
  }
  return changes;
}

@Injectable()
export class EntityChangeService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly audit: AuditService,
  ) {}
  private get db() { return this.drizzle.db; }

  async recordChange(params: {
    entityType: string;
    entityId: string;
    changeType: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    changedBy?: string;
    action: string;
    module?: string;
    reason?: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const fieldChanges = diffObjects(params.before ?? {}, params.after ?? {});
    if (Object.keys(fieldChanges).length) {
      await this.db.insert(entityChanges).values({
        entityType: params.entityType,
        entityId: params.entityId,
        changeType: params.changeType,
        fieldChanges,
        changedBy: params.changedBy,
      });
    }
    await this.audit.log({
      adminUserId: params.changedBy,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      oldValues: params.before,
      newValues: { ...params.after, _device: parseDevice(params.userAgent) },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      module: params.module,
      reason: params.reason,
    } as never);
  }
}
