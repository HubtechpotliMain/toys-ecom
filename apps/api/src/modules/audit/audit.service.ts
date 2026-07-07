import { Injectable } from '@nestjs/common';
import { AuditRepository } from './audit.repository';

@Injectable()
export class AuditService {
  constructor(private readonly repo: AuditRepository) {}

  log(data: {
    adminUserId?: string;
    action: string;
    entityType: string;
    entityId?: string;
    oldValues?: unknown;
    newValues?: unknown;
    ipAddress?: string;
    userAgent?: string;
    module?: string;
    reason?: string;
  }) {
    return this.repo.create(data as never);
  }

  list(opts: {
    page?: number;
    limit?: number;
    q?: string;
    module?: string;
    action?: string;
    entityType?: string;
    adminUserId?: string;
    from?: string;
    to?: string;
  } = {}) {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 50;
    const offset = (page - 1) * limit;
    return this.repo.list({ ...opts, limit, offset });
  }

  async exportCsv(opts: Parameters<AuditService['list']>[0] = {}) {
    const rows = await this.repo.list({ ...opts, limit: 5000, offset: 0 });
    const lines = ['id,action,module,entity_type,entity_id,admin,created_at'];
    for (const r of rows) {
      lines.push(`${r.id},"${r.action}","${r.module ?? ''}","${r.entityType}","${r.entityId ?? ''}","${r.adminName}","${r.createdAt?.toISOString() ?? ''}"`);
    }
    return lines.join('\n');
  }
}
