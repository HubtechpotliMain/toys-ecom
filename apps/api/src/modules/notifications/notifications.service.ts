import { Injectable } from '@nestjs/common';
import { NotificationsRepository } from './notifications.repository';

@Injectable()
export class NotificationsService {
  constructor(private readonly repo: NotificationsRepository) {}

  list(userId: string) { return this.repo.listForUser(userId); }
  async markRead(userId: string, id: string) { await this.repo.markRead(id, userId); return { message: 'Marked as read' }; }
  async send(userId: string, data: { title: string; message: string; type: string; linkUrl?: string }) {
    return this.repo.createForUser({ userId, ...data });
  }
  async broadcast(data: { title: string; message: string; type: string; linkUrl?: string }) {
    return this.repo.createBroadcast(data);
  }
}
