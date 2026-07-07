import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { createDatabase, importExportJobs } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

@Injectable()
export class ImportExportRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(data: typeof importExportJobs.$inferInsert) {
    return this.db.insert(importExportJobs).values(data).returning();
  }

  get(id: string) {
    return this.db.select().from(importExportJobs).where(eq(importExportJobs.id, id)).limit(1);
  }

  update(id: string, data: Partial<typeof importExportJobs.$inferInsert>) {
    return this.db.update(importExportJobs).set({ ...data, updatedAt: new Date() }).where(eq(importExportJobs.id, id)).returning();
  }

  list(createdBy?: string, limit = 50) {
    if (createdBy) {
      return this.db.select().from(importExportJobs).where(eq(importExportJobs.createdBy, createdBy)).orderBy(desc(importExportJobs.createdAt)).limit(limit);
    }
    return this.db.select().from(importExportJobs).orderBy(desc(importExportJobs.createdAt)).limit(limit);
  }
}
