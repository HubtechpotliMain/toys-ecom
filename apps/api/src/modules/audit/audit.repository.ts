import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { adminUsers, auditLogs, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AuditRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof auditLogs.$inferInsert) { return this.db.insert(auditLogs).values(d).returning(); }

  async list(opts: {
    limit?: number;
    offset?: number;
    q?: string;
    module?: string;
    action?: string;
    entityType?: string;
    adminUserId?: string;
    outcome?: string;
    from?: string;
    to?: string;
  }) {
    const limit = opts.limit ?? 100;
    const offset = opts.offset ?? 0;
    const conds = [];
    if (opts.q) {
      conds.push(sql`(${auditLogs.action} ILIKE ${'%' + opts.q + '%'} OR ${auditLogs.entityType} ILIKE ${'%' + opts.q + '%'} OR coalesce(${auditLogs.actorEmail}, ${adminUsers.email}, '') ILIKE ${'%' + opts.q + '%'})`);
    }
    if (opts.module) conds.push(eq(auditLogs.module, opts.module));
    if (opts.action) conds.push(eq(auditLogs.action, opts.action));
    if (opts.entityType) conds.push(eq(auditLogs.entityType, opts.entityType));
    if (opts.adminUserId) conds.push(eq(auditLogs.adminUserId, opts.adminUserId));
    if (opts.outcome) conds.push(eq(auditLogs.outcome, opts.outcome));
    if (opts.from) conds.push(gte(auditLogs.createdAt, new Date(opts.from)));
    if (opts.to) conds.push(lte(auditLogs.createdAt, new Date(opts.to)));

    const rows = await this.db
      .select({
        id: auditLogs.id,
        adminUserId: auditLogs.adminUserId,
        // `actor_email` is the snapshot taken at write time; the join is only a
        // fallback for rows written before that column existed.
        adminName: sql<string>`coalesce(${adminUsers.firstName} || ' ' || ${adminUsers.lastName}, ${auditLogs.actorEmail}, ${adminUsers.email}, 'System')`,
        actorEmail: auditLogs.actorEmail,
        actorRole: auditLogs.actorRole,
        targetAdminId: auditLogs.targetAdminId,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        oldValues: auditLogs.oldValues,
        newValues: auditLogs.newValues,
        ipAddress: auditLogs.ipAddress,
        userAgent: auditLogs.userAgent,
        requestId: auditLogs.requestId,
        sessionId: auditLogs.sessionId,
        outcome: auditLogs.outcome,
        module: auditLogs.module,
        reason: auditLogs.reason,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(adminUsers, eq(auditLogs.adminUserId, adminUsers.id))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
      .offset(offset);
    return rows;
  }
}
