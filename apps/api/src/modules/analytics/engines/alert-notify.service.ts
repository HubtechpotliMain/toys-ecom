import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  adminUsers,
  analyticsAlertChannels,
  createDatabase,
  emailQueue,
  whatsappQueue,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

const SEVERITY_RANK: Record<string, number> = {
  info: 1,
  warning: 2,
  critical: 3,
};

/** Fan-out analytics alerts to email + WhatsApp via notification queues */
@Injectable()
export class AlertNotifyService {
  private readonly logger = new Logger(AlertNotifyService.name);

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  async notifyAlert(input: {
    title: string;
    message: string;
    severity: string;
    alertType: string;
    eventId: string;
  }) {
    const channels = await this.db
      .select()
      .from(analyticsAlertChannels)
      .where(eq(analyticsAlertChannels.isActive, true));

    const severityRank = SEVERITY_RANK[input.severity] ?? 2;
    let emailed = 0;
    let whatsapped = 0;

    for (const ch of channels) {
      const minRank = SEVERITY_RANK[ch.minSeverity] ?? 2;
      if (severityRank < minRank) continue;

      if (ch.channel === 'email') {
        await this.db.insert(emailQueue).values({
          toEmail: ch.target,
          subject: `[KJ Alert · ${input.severity}] ${input.title}`,
          bodyHtml: `<p><strong>${input.title}</strong></p><p>${input.message}</p><p>Type: ${input.alertType}<br/>Event: ${input.eventId}</p><p><a href="/analytics/alerts">Open Alerts</a></p>`,
          bodyText: `${input.title}\n${input.message}\nType: ${input.alertType}`,
          status: 'pending',
        });
        emailed += 1;
      }

      if (ch.channel === 'whatsapp') {
        await this.db.insert(whatsappQueue).values({
          toPhone: ch.target,
          message: `KJ Alert (${input.severity}): ${input.title} — ${input.message}`,
          templateSlug: 'analytics.alert',
          templateData: {
            severity: input.severity,
            alertType: input.alertType,
            eventId: input.eventId,
          },
          status: 'pending',
        });
        whatsapped += 1;
      }
    }

    // Fallback: email all active admins when no channels configured and severity >= warning
    if (!channels.length && severityRank >= 2) {
      const admins = await this.db
        .select({ email: adminUsers.email })
        .from(adminUsers)
        .where(and(eq(adminUsers.isActive, true)));
      for (const admin of admins.slice(0, 20)) {
        await this.db.insert(emailQueue).values({
          toEmail: admin.email,
          subject: `[KJ Alert · ${input.severity}] ${input.title}`,
          bodyHtml: `<p><strong>${input.title}</strong></p><p>${input.message}</p>`,
          status: 'pending',
        });
        emailed += 1;
      }
    }

    this.logger.log(`Alert notify: email=${emailed} whatsapp=${whatsapped}`);
    return { emailed, whatsapped };
  }

  listChannels() {
    return this.db.select().from(analyticsAlertChannels).orderBy(analyticsAlertChannels.channel);
  }

  async createChannel(data: {
    channel: 'email' | 'whatsapp';
    target: string;
    minSeverity?: string;
    isActive?: boolean;
  }) {
    const [row] = await this.db
      .insert(analyticsAlertChannels)
      .values({
        channel: data.channel,
        target: data.target,
        minSeverity: data.minSeverity ?? 'warning',
        isActive: data.isActive ?? true,
      })
      .returning();
    return row;
  }
}
