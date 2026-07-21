import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';
import { SecurityRepository } from '../security.repository';
import type { SecurityEventType, SecuritySeverity } from '../security.constants';

@Injectable()
export class SecurityAuditGatewayService {
  private readonly logger = new Logger(SecurityAuditGatewayService.name);

  constructor(
    private readonly repo: SecurityRepository,
    private readonly audit: AuditService,
  ) {}

  async record(input: {
    eventType: SecurityEventType | string;
    severity?: SecuritySeverity | string;
    actorType?: string;
    actorId?: string;
    targetType?: string;
    targetId?: string;
    ipAddress?: string;
    userAgent?: string;
    requestId?: string;
    payload?: Record<string, unknown>;
    /** Also write to classic audit_logs when admin action */
    mirrorAdminAudit?: boolean;
    adminAction?: string;
    module?: string;
  }) {
    try {
      const [event] = await this.repo.insertEvent({
        eventType: input.eventType,
        severity: input.severity ?? 'info',
        actorType: input.actorType,
        actorId: input.actorId,
        targetType: input.targetType,
        targetId: input.targetId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        requestId: input.requestId,
        payload: input.payload,
      });

      if (input.mirrorAdminAudit && input.actorType === 'admin' && input.actorId) {
        await this.audit.log({
          adminUserId: input.actorId,
          action: input.adminAction ?? input.eventType,
          entityType: input.targetType ?? 'security',
          entityId: input.targetId,
          newValues: input.payload,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          module: input.module ?? 'security',
        });
      }

      return event;
    } catch (err) {
      this.logger.warn(`Failed to record security event: ${(err as Error).message}`);
      return null;
    }
  }

  list(opts?: Parameters<SecurityRepository['listEvents']>[0]) {
    return this.repo.listEvents(opts);
  }

  listClassicAudit(opts?: Parameters<AuditService['list']>[0]) {
    return this.audit.list(opts);
  }
}
