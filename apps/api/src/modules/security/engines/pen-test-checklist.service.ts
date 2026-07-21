import { Injectable, Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, securityPenTestItems } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

@Injectable()
export class PenTestChecklistService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  list() {
    return this.db.select().from(securityPenTestItems);
  }

  async updateStatus(
    id: string,
    status: 'pending' | 'pass' | 'fail' | 'mitigated',
    opts?: { notes?: string; adminId?: string },
  ) {
    return this.db
      .update(securityPenTestItems)
      .set({
        status,
        notes: opts?.notes,
        lastCheckedAt: new Date(),
        checkedBy: opts?.adminId,
        updatedAt: new Date(),
      })
      .where(eq(securityPenTestItems.id, id))
      .returning();
  }

  async summary() {
    const items = await this.list();
    const byStatus: Record<string, number> = {};
    for (const item of items) {
      byStatus[item.status] = (byStatus[item.status] ?? 0) + 1;
    }
    return {
      total: items.length,
      byStatus,
      owaspCoverage: items.filter((i) => i.owaspId).length,
      items,
    };
  }
}
