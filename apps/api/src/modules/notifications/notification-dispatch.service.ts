import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  createDatabase,
  customerPreferences,
  emailQueue,
  pushNotifications,
  smsQueue,
  users,
  whatsappQueue,
} from '@repo/database';
import type { NotificationType } from '@repo/types';
import { DRIZZLE } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';
import { NotificationsRepository } from './notifications.repository';
import { PushSenderService } from './push-sender.service';
import { Optional } from '@nestjs/common';

/**
 * Service messages about something the customer already did (an order, a
 * payment, a return). Delivered to every registered device regardless of the
 * promotional-push preference — the same rule email follows.
 */
export const TRANSACTIONAL_PUSH_TYPES = new Set<string>([
  'order_confirmed',
  'payment_success',
  'payment_failed',
  'order_packed',
  'order_shipped',
  'out_for_delivery',
  'delivered',
  'order_cancelled',
  'return_approved',
  'refund_processed',
  'refund_completed',
  'account_security',
  'password_changed',
]);

export interface DispatchPayload {
  userId: string;
  title: string;
  message: string;
  type: NotificationType | string;
  linkUrl?: string;
  email?: { subject: string; html: string };
  sms?: { phone: string; message: string };
  whatsapp?: { phone: string; message: string };
}

@Injectable()
export class NotificationDispatchService {
  constructor(
    private readonly repo: NotificationsRepository,
    private readonly redis: RedisService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    @Optional() private readonly pushSender?: PushSenderService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  private async getPrefs(userId: string) {
    const [prefs] = await this.db
      .select()
      .from(customerPreferences)
      .where(eq(customerPreferences.userId, userId))
      .limit(1);
    return (
      prefs ?? {
        notificationEmail: true,
        notificationSms: false,
        notificationWhatsapp: false,
        notificationPush: false,
        marketingPush: false,
      }
    );
  }

  async dispatch(payload: DispatchPayload) {
    const prefs = await this.getPrefs(payload.userId);
    const [row] = await this.repo.createForUser({
      userId: payload.userId,
      title: payload.title,
      message: payload.message,
      type: payload.type,
      linkUrl: payload.linkUrl ?? null,
      isRead: false,
    });

    if (prefs.notificationEmail && payload.email) {
      const [user] = await this.db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
      const toEmail = user?.email;
      if (toEmail) {
        await this.db.insert(emailQueue).values({
          toEmail,
          subject: payload.email.subject,
          bodyHtml: payload.email.html,
          status: 'pending',
        });
      }
    }

    if (prefs.notificationSms && payload.sms?.phone) {
      await this.db.insert(smsQueue).values({
        toPhone: payload.sms.phone,
        message: payload.sms.message,
        status: 'pending',
      });
    }

    if (prefs.notificationWhatsapp && payload.whatsapp?.phone) {
      await this.db.insert(whatsappQueue).values({
        toPhone: payload.whatsapp.phone,
        message: payload.whatsapp.message,
        status: 'pending',
      });
    }

    // Transactional pushes are service messages; promotional ones need the
    // explicit marketing_push consent (notification_push alone keeps the
    // legacy meaning of "I want pushes about my account").
    const wantsPush = TRANSACTIONAL_PUSH_TYPES.has(String(payload.type))
      ? true
      : Boolean(prefs.notificationPush && (prefs as { marketingPush?: boolean }).marketingPush);
    if (wantsPush) {
      const [pushRow] = await this.db
        .insert(pushNotifications)
        .values({
          userId: payload.userId,
          title: payload.title,
          body: payload.message,
          data: { type: payload.type, linkUrl: payload.linkUrl ?? null, notificationId: row?.id ?? null },
          status: 'pending',
        })
        .returning({ id: pushNotifications.id });
      if (pushRow) await this.pushSender?.enqueue(pushRow.id, String(payload.type));
    }

    const unread = await this.repo.countUnread(payload.userId);
    await this.redis.setJson(
      `notifications:unread:${payload.userId}`,
      {
        unreadCount: unread[0]?.count ?? 0,
        latestId: row?.id,
      },
      60,
    );

    return row;
  }
}
