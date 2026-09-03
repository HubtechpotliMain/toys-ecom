import { Injectable, Logger } from '@nestjs/common';
import { AuditRepository } from './audit.repository';
import { diffAuditValues, redactAuditValue } from './audit-redaction';
import { AUDIT_OUTCOME, type AuditAction, type AuditOutcome } from './audit.events';

/** Everything needed to attribute an action, gathered once per request. */
export interface AuditActor {
  adminUserId?: string;
  /** Snapshot — the account may later be renamed, re-roled or removed. */
  email?: string;
  role?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  sessionId?: string;
}

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string;
  targetAdminId?: string;
  oldValues?: unknown;
  newValues?: unknown;
  module?: string;
  reason?: string;
  outcome?: AuditOutcome;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly repo: AuditRepository) {}

  /**
   * Legacy signature, kept so the existing PLM / SEO / security call sites keep
   * working unchanged. New code should prefer `record()`, which takes a
   * structured actor.
   */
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
    return this.record(
      {
        adminUserId: data.adminUserId,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      },
      {
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId,
        oldValues: data.oldValues,
        newValues: data.newValues,
        module: data.module,
        reason: data.reason,
      },
    );
  }

  /**
   * Write one audit row. Redaction happens HERE rather than at the call site,
   * so no caller can leak a secret into an append-only table by accident.
   *
   * Returns the inserted row. Callers that must not fail on a logging error
   * should use `recordSafe`.
   */
  async record(actor: AuditActor, entry: AuditEntry) {
    const row = await this.repo.create({
      adminUserId: actor.adminUserId ?? null,
      actorEmail: actor.email ?? null,
      actorRole: actor.role ?? null,
      targetAdminId: entry.targetAdminId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      oldValues: (redactAuditValue(entry.oldValues ?? null) ?? null) as never,
      newValues: (redactAuditValue(entry.newValues ?? null) ?? null) as never,
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
      requestId: actor.requestId ?? null,
      sessionId: actor.sessionId ?? null,
      outcome: entry.outcome ?? AUDIT_OUTCOME.SUCCESS,
      module: entry.module ?? null,
      reason: entry.reason ?? null,
    } as never);
    return row;
  }

  /**
   * Fire-and-forget variant for paths where an audit failure must not break the
   * user-facing operation (a successful login should not 500 because the audit
   * insert timed out). The failure is logged loudly so it is still visible —
   * a silent gap in the trail is itself a security event.
   *
   * NOT for identity, money or configuration changes: those use `record()`
   * inside the same transaction as the change, so the change fails if it
   * cannot be recorded.
   */
  recordSafe(actor: AuditActor, entry: AuditEntry): void {
    void this.record(actor, entry).catch((err) => {
      this.logger.error(
        `AUDIT WRITE FAILED action=${entry.action} entity=${entry.entityType} — ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });
  }

  /** Record a mutation, storing only the fields that actually changed. */
  recordChange(
    actor: AuditActor,
    entry: Omit<AuditEntry, 'oldValues' | 'newValues'> & {
      before?: Record<string, unknown> | null;
      after?: Record<string, unknown> | null;
    },
  ) {
    const { oldValues, newValues } = diffAuditValues(entry.before, entry.after);
    return this.record(actor, { ...entry, oldValues, newValues });
  }

  /** Convenience for the common security-event shape. */
  security(actor: AuditActor, action: AuditAction, entry: Partial<AuditEntry> = {}) {
    return this.record(actor, {
      entityType: 'admin_user',
      module: 'security',
      ...entry,
      action,
    });
  }

  list(opts: {
    page?: number;
    limit?: number;
    q?: string;
    module?: string;
    action?: string;
    entityType?: string;
    adminUserId?: string;
    outcome?: string;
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
    const lines = [
      'id,created_at,action,outcome,module,entity_type,entity_id,actor_email,actor_role,ip_address,request_id,reason',
    ];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.createdAt?.toISOString() ?? '',
          r.action,
          r.outcome ?? '',
          r.module ?? '',
          r.entityType,
          r.entityId ?? '',
          r.actorEmail ?? r.adminName ?? '',
          r.actorRole ?? '',
          r.ipAddress ?? '',
          r.requestId ?? '',
          r.reason ?? '',
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(','),
      );
    }
    return lines.join('\n');
  }
}
