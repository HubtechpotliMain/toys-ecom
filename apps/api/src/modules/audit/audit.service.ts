import { Injectable } from '@nestjs/common';
import { AuditRepository } from './audit.repository';

@Injectable()
export class AuditService {
  constructor(private readonly repo: AuditRepository) {}

  log(data: { adminUserId?: string; action: string; entityType: string; entityId?: string; oldValues?: unknown; newValues?: unknown; ipAddress?: string; userAgent?: string }) {
    return this.repo.create(data as never);
  }

  list(page = 1, limit = 50) {
    const offset = (page - 1) * limit;
    return this.repo.list(limit, offset);
  }
}
