import { Inject, Injectable } from '@nestjs/common';
import { aiSearchLogs, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

@Injectable()
export class CustomerAiRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  createSearchLog(data: typeof aiSearchLogs.$inferInsert) {
    return this.db.insert(aiSearchLogs).values(data).returning();
  }
}
