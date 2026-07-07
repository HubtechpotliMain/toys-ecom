import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { createDatabase, notifications, userNotifications } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

export interface NotificationListOpts {
  page?: number;
  limit?: number;
  type?: string;
  search?: string;
}

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  private inboxWhere(userId: string) {
    return and(eq(userNotifications.userId, userId), isNull(userNotifications.deletedAt));
  }

  listPaginated(userId: string, opts: NotificationListOpts = {}) {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 20;
    const offset = (page - 1) * limit;
    const conditions = [this.inboxWhere(userId)!];
    if (opts.type) conditions.push(eq(userNotifications.type, opts.type));
    if (opts.search) {
      conditions.push(
        or(
          ilike(userNotifications.title, `%${opts.search}%`),
          ilike(userNotifications.message, `%${opts.search}%`),
        )!,
      );
    }
    return this.db
      .select()
      .from(userNotifications)
      .where(and(...conditions))
      .orderBy(desc(userNotifications.createdAt))
      .limit(limit)
      .offset(offset);
  }

  countInbox(userId: string, opts: Pick<NotificationListOpts, 'type' | 'search'> = {}) {
    const conditions = [this.inboxWhere(userId)!];
    if (opts.type) conditions.push(eq(userNotifications.type, opts.type));
    if (opts.search) {
      conditions.push(
        or(
          ilike(userNotifications.title, `%${opts.search}%`),
          ilike(userNotifications.message, `%${opts.search}%`),
        )!,
      );
    }
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(userNotifications)
      .where(and(...conditions));
  }

  countUnread(userId: string) {
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(userNotifications)
      .where(and(this.inboxWhere(userId)!, eq(userNotifications.isRead, false)));
  }

  createForUser(d: typeof userNotifications.$inferInsert) {
    return this.db.insert(userNotifications).values(d).returning();
  }

  markRead(id: string, userId: string) {
    return this.db
      .update(userNotifications)
      .set({ isRead: true, readAt: new Date(), updatedAt: new Date() })
      .where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId), isNull(userNotifications.deletedAt)));
  }

  markAllRead(userId: string) {
    return this.db
      .update(userNotifications)
      .set({ isRead: true, readAt: new Date(), updatedAt: new Date() })
      .where(and(this.inboxWhere(userId)!, eq(userNotifications.isRead, false)));
  }

  softDelete(id: string, userId: string) {
    return this.db
      .update(userNotifications)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId), isNull(userNotifications.deletedAt)));
  }

  softDeleteAll(userId: string) {
    return this.db
      .update(userNotifications)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(this.inboxWhere(userId)!);
  }

  createBroadcast(d: typeof notifications.$inferInsert) {
    return this.db.insert(notifications).values(d).returning();
  }

  getLatestId(userId: string) {
    return this.db
      .select({ id: userNotifications.id, createdAt: userNotifications.createdAt })
      .from(userNotifications)
      .where(this.inboxWhere(userId)!)
      .orderBy(desc(userNotifications.createdAt))
      .limit(1);
  }
}
