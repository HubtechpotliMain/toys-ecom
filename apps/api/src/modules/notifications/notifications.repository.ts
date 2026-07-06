import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { createDatabase, notifications, userNotifications } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listForUser(userId: string, limit = 50) { return this.db.select().from(userNotifications).where(eq(userNotifications.userId, userId)).orderBy(desc(userNotifications.createdAt)).limit(limit); }
  createForUser(d: typeof userNotifications.$inferInsert) { return this.db.insert(userNotifications).values(d).returning(); }
  markRead(id: string, userId: string) { return this.db.update(userNotifications).set({ isRead: true, readAt: new Date() }).where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId))); }
  createBroadcast(d: typeof notifications.$inferInsert) { return this.db.insert(notifications).values(d).returning(); }
}
