import { Inject, Injectable } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import { auditLogs, createDatabase } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AuditRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof auditLogs.$inferInsert) { return this.db.insert(auditLogs).values(d).returning(); }
  list(limit = 100, offset = 0) { return this.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit).offset(offset); }
}
