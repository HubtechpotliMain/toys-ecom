import { Injectable } from '@nestjs/common';
import type { NotificationItem, NotificationListResponse } from '@repo/types';
import { NotificationsRepository, type NotificationListOpts } from './notifications.repository';
import { NotificationDispatchService } from './notification-dispatch.service';
import { Inject } from '@nestjs/common';
import { eq, isNull } from 'drizzle-orm';
import { createDatabase, users } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly repo: NotificationsRepository,
    private readonly dispatch: NotificationDispatchService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {}

  private mapRow(row: {
    id: string;
    title: string;
    message: string;
    type: string;
    linkUrl: string | null;
    isRead: boolean;
    readAt: Date | null;
    createdAt: Date;
  }): NotificationItem {
    return {
      id: row.id,
      title: row.title,
      message: row.message,
      type: row.type,
      linkUrl: row.linkUrl,
      isRead: row.isRead,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async list(userId: string, opts: NotificationListOpts = {}): Promise<NotificationListResponse> {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 20;
    const rows = await this.repo.listPaginated(userId, { ...opts, page, limit });
    const [totalRow] = await this.repo.countInbox(userId, opts);
    const [unreadRow] = await this.repo.countUnread(userId);
    const total = totalRow?.count ?? 0;
    return {
      data: rows.map((r) => this.mapRow(r)),
      meta: {
        page,
        limit,
        total,
        unreadCount: unreadRow?.count ?? 0,
        hasMore: page * limit < total,
      },
    };
  }

  unreadCount(userId: string) {
    return this.repo.countUnread(userId).then(([r]) => ({ unreadCount: r?.count ?? 0 }));
  }

  async markRead(userId: string, id: string) {
    await this.repo.markRead(id, userId);
    return { message: 'Marked as read' };
  }

  async markAllRead(userId: string) {
    await this.repo.markAllRead(userId);
    return { message: 'All marked as read' };
  }

  async deleteOne(userId: string, id: string) {
    await this.repo.softDelete(id, userId);
    return { message: 'Notification deleted' };
  }

  async deleteAll(userId: string) {
    await this.repo.softDeleteAll(userId);
    return { message: 'All notifications deleted' };
  }

  send(userId: string, data: { title: string; message: string; type: string; linkUrl?: string; email?: { subject: string; html: string } }) {
    return this.dispatch.dispatch({ userId, ...data });
  }

  async broadcast(data: { title: string; message: string; type: string; linkUrl?: string }) {
    const [broadcast] = await this.repo.createBroadcast(data);
    const activeUsers = await this.drizzle.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(isNull(users.deletedAt))
      .limit(500);
    for (const user of activeUsers) {
      await this.dispatch.dispatch({
        userId: user.id,
        title: data.title,
        message: data.message,
        type: data.type,
        linkUrl: data.linkUrl,
        email: user.email
          ? { subject: data.title, html: `<p>${data.message}</p>` }
          : undefined,
      });
    }
    return { broadcast, fanOutCount: activeUsers.length };
  }

  async listBroadcasts(opts: { q?: string; limit?: number } = {}) {
    const rows = await this.repo.listBroadcasts(opts);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      recipientCount: Number(r.recipientCount ?? 0),
      sentAt: r.sentAt.toISOString(),
      status: r.status ?? 'sent',
    }));
  }

  async streamState(userId: string) {
    const [unread] = await this.repo.countUnread(userId);
    const [latest] = await this.repo.getLatestId(userId);
    return {
      unreadCount: unread?.count ?? 0,
      latestId: latest?.id ?? null,
      latestAt: latest?.createdAt?.toISOString() ?? null,
    };
  }
}
