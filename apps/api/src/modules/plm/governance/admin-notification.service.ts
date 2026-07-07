import { Injectable } from '@nestjs/common';
import { PlmGovernanceRepository } from './plm-governance.repository';

@Injectable()
export class AdminNotificationService {
  constructor(private readonly repo: PlmGovernanceRepository) {}

  async notifyPermissionHolders(
    permission: string,
    input: { type: string; title: string; message: string; linkUrl?: string; metadata?: Record<string, unknown> },
  ) {
    const admins = await this.repo.listAdminsWithPermission(permission);
    const rows = [];
    for (const admin of admins) {
      const [row] = await this.repo.createAdminNotification({
        adminUserId: admin.id,
        type: input.type,
        title: input.title,
        message: input.message,
        linkUrl: input.linkUrl ?? null,
        metadata: input.metadata ?? {},
      });
      if (row) rows.push(row);
    }
    return rows;
  }

  notifyAdmin(
    adminUserId: string,
    input: { type: string; title: string; message: string; linkUrl?: string; metadata?: Record<string, unknown> },
  ) {
    return this.repo.createAdminNotification({
      adminUserId,
      type: input.type,
      title: input.title,
      message: input.message,
      linkUrl: input.linkUrl ?? null,
      metadata: input.metadata ?? {},
    });
  }

  listForAdmin(adminUserId: string, limit = 50) {
    return this.repo.listAdminNotifications(adminUserId, limit);
  }
}
