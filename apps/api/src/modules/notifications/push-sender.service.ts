import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { and, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { createDatabase, pushNotifications } from '@repo/database';
import { DRIZZLE, QUEUE_NAMES } from '../../common/constants';
import { QueueService } from '../../queue/queue.module';
import { AppConfigService } from '../../config/config.service';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { DeviceTokensService } from './device-tokens.service';
import { pushPayloadFor } from './push-payload';

/** Minimal surface of expo-server-sdk we use, so the SDK stays an optional import. */
interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: 'default' | null;
  channelId?: string;
  priority?: 'default' | 'normal' | 'high';
  badge?: number;
  categoryId?: string;
}
interface ExpoPushTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}
interface ExpoPushReceipt {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}
interface ExpoLike {
  chunkPushNotifications(msgs: ExpoPushMessage[]): ExpoPushMessage[][];
  sendPushNotificationsAsync(msgs: ExpoPushMessage[]): Promise<ExpoPushTicket[]>;
  chunkPushNotificationReceiptIds(ids: string[]): string[][];
  getPushNotificationReceiptsAsync(ids: string[]): Promise<Record<string, ExpoPushReceipt>>;
}

const MAX_ATTEMPTS = 5;
const RECEIPT_DELAY_MS = 15 * 60 * 1000;
/** Quiet hours for promotional pushes, in IST. */
const QUIET_START_HOUR = 22;
const QUIET_END_HOUR = 8;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
/** Promotional pushes per user per day. */
const PROMO_DAILY_CAP = 2;

type PushJob =
  | { kind: 'send'; pushId: string }
  | { kind: 'receipts'; pushId: string; tickets: Array<{ token: string; ticketId: string }> };

/**
 * Drains the `push_notifications` outbox through Expo's push service
 * (docs/mobile/01-mobile-architecture.md §10).
 *
 * One outbox row fans out to every active device token of its user. Tickets
 * are checked for receipts ~15 minutes later; `DeviceNotRegistered` revokes
 * the token, anything else is logged on the row. Promotional rows respect
 * quiet hours (delayed, not dropped) and a per-user daily cap.
 */
@Injectable()
export class PushSenderService implements OnModuleInit {
  private readonly logger = new Logger(PushSenderService.name);
  private expo: ExpoLike | null = null;
  private expoLoad: Promise<ExpoLike | null> | null = null;

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly queue: QueueService,
    private readonly config: AppConfigService,
    private readonly devices: DeviceTokensService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async onModuleInit() {
    await softModuleInit(this.logger, 'PushSender worker', () => {
      this.queue.registerWorker<PushJob & Record<string, unknown>>(
        QUEUE_NAMES.PUSH,
        async (job) => this.process(job.data as PushJob),
        2,
      );
    });
  }

  /** Lazily import the SDK so an API instance without it (or in tests) still boots. */
  private async client(): Promise<ExpoLike | null> {
    if (this.expo) return this.expo;
    if (!this.expoLoad) {
      const dynamicImport = new Function('m', 'return import(m)') as (m: string) => Promise<Record<string, unknown>>;
      this.expoLoad = dynamicImport('expo-server-sdk')
        .then((mod) => {
          const Expo = (mod['Expo'] ?? (mod['default'] as { Expo?: unknown })?.['Expo'] ?? mod['default']) as
            | (new (opts?: Record<string, unknown>) => ExpoLike)
            | undefined;
          if (!Expo) throw new Error('expo-server-sdk export not found');
          this.expo = new Expo({ useFcmV1: true });
          return this.expo;
        })
        .catch((err) => {
          this.logger.error(`expo-server-sdk unavailable — pushes stay pending: ${err instanceof Error ? err.message : err}`);
          return null;
        });
    }
    return this.expoLoad;
  }

  /** Called by NotificationDispatchService right after the outbox insert. */
  async enqueue(pushId: string, type: string) {
    const delay = this.promotional(type) ? this.quietHoursDelayMs() : 0;
    const queued = await this.queue.addJob(QUEUE_NAMES.PUSH, 'send', { kind: 'send', pushId }, delay ? { delay } : undefined);
    if (!queued && !delay) {
      // No queue (Redis down) — deliver inline rather than never.
      this.logger.warn(`PUSH enqueue failed for ${pushId} — sending inline`);
      void this.process({ kind: 'send', pushId }).catch((err) =>
        this.logger.error(`Inline push failed for ${pushId}: ${err instanceof Error ? err.message : err}`),
      );
    }
  }

  promotional(type: string): boolean {
    return ['offer', 'festival_offer', 'coupon_received', 'wishlist_reminder', 'new_feature', 'price_drop', 'back_in_stock'].includes(type);
  }

  /** Milliseconds until quiet hours end, or 0 when sending now is fine. */
  quietHoursDelayMs(now = new Date()): number {
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    const hour = ist.getUTCHours();
    if (hour >= QUIET_END_HOUR && hour < QUIET_START_HOUR) return 0;
    const next = new Date(ist);
    next.setUTCHours(QUIET_END_HOUR, 0, 0, 0);
    if (hour >= QUIET_START_HOUR) next.setUTCDate(next.getUTCDate() + 1);
    return Math.max(0, next.getTime() - ist.getTime());
  }

  private async promoCountToday(userId: string): Promise<number> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(pushNotifications)
      .where(
        and(
          eq(pushNotifications.userId, userId),
          eq(pushNotifications.status, 'sent'),
          sql`${pushNotifications.sentAt} > ${since}`,
          sql`coalesce(${pushNotifications.data}->>'type', '') in ('offer','festival_offer','coupon_received','wishlist_reminder','new_feature')`,
        ),
      );
    return row?.count ?? 0;
  }

  async process(job: PushJob) {
    if (job.kind === 'receipts') return this.checkReceipts(job.pushId, job.tickets);
    return this.send(job.pushId);
  }

  async send(pushId: string) {
    const [row] = await this.db.select().from(pushNotifications).where(eq(pushNotifications.id, pushId)).limit(1);
    if (!row || row.status === 'sent') return;
    if (row.attempts >= MAX_ATTEMPTS) {
      await this.mark(pushId, 'failed', 'max_attempts');
      return;
    }
    const data = (row.data ?? {}) as { type?: string; linkUrl?: string | null; notificationId?: string | null };
    const type = String(data.type ?? 'offer');

    if (this.promotional(type) && (await this.promoCountToday(row.userId)) >= PROMO_DAILY_CAP) {
      await this.mark(pushId, 'skipped', 'daily_cap');
      return;
    }

    const targets = await this.devices.listActiveForUser(row.userId);
    if (!targets.length) {
      await this.mark(pushId, 'skipped', 'no_devices');
      return;
    }

    const expo = await this.client();
    if (!expo) {
      await this.db
        .update(pushNotifications)
        .set({ attempts: row.attempts + 1, lastError: 'sdk_unavailable', updatedAt: new Date() })
        .where(eq(pushNotifications.id, pushId));
      return;
    }

    const payload = pushPayloadFor({
      type,
      title: row.title,
      body: row.body,
      linkUrl: data.linkUrl ?? null,
      notificationId: data.notificationId ?? null,
      webUrl: this.config.webAppUrl,
    });
    const messages: ExpoPushMessage[] = targets.map((t) => ({ to: t.expoPushToken, ...payload }));

    const ticketsWithTokens: Array<{ token: string; ticketId: string }> = [];
    let errors = 0;
    for (const chunk of expo.chunkPushNotifications(messages)) {
      try {
        const tickets = await expo.sendPushNotificationsAsync(chunk);
        tickets.forEach((ticket, i) => {
          const token = chunk[i]?.to;
          if (!token) return;
          if (ticket.status === 'ok' && ticket.id) {
            ticketsWithTokens.push({ token, ticketId: ticket.id });
          } else {
            errors += 1;
            void this.handleError(token, ticket.details?.error, ticket.message);
          }
        });
      } catch (err) {
        errors += chunk.length;
        this.logger.warn(`Expo push chunk failed for ${pushId}: ${err instanceof Error ? err.message : err}`);
      }
    }

    if (ticketsWithTokens.length === 0) {
      const attempts = row.attempts + 1;
      await this.db
        .update(pushNotifications)
        .set({ attempts, lastError: 'no_tickets', status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', updatedAt: new Date() })
        .where(eq(pushNotifications.id, pushId));
      if (attempts < MAX_ATTEMPTS) {
        await this.queue.addJob(QUEUE_NAMES.PUSH, 'send', { kind: 'send', pushId }, { delay: Math.min(60_000 * 2 ** attempts, 30 * 60_000) });
      }
      return;
    }

    await this.db
      .update(pushNotifications)
      .set({ status: 'sent', sentAt: new Date(), attempts: row.attempts + 1, lastError: errors ? `partial:${errors}` : null, updatedAt: new Date() })
      .where(eq(pushNotifications.id, pushId));

    await this.queue.addJob(
      QUEUE_NAMES.PUSH,
      'receipts',
      { kind: 'receipts', pushId, tickets: ticketsWithTokens },
      { delay: RECEIPT_DELAY_MS },
    );
  }

  async checkReceipts(pushId: string, tickets: Array<{ token: string; ticketId: string }>) {
    const expo = await this.client();
    if (!expo || !tickets.length) return;
    const byTicket = new Map(tickets.map((t) => [t.ticketId, t.token]));
    for (const chunk of expo.chunkPushNotificationReceiptIds(tickets.map((t) => t.ticketId))) {
      try {
        const receipts = await expo.getPushNotificationReceiptsAsync(chunk);
        for (const [ticketId, receipt] of Object.entries(receipts)) {
          if (receipt.status === 'ok') continue;
          const token = byTicket.get(ticketId);
          if (token) await this.handleError(token, receipt.details?.error, receipt.message);
        }
      } catch (err) {
        this.logger.warn(`Expo receipt check failed for ${pushId}: ${err instanceof Error ? err.message : err}`);
      }
    }
  }

  private async handleError(token: string, code: string | undefined, message: string | undefined) {
    if (code === 'DeviceNotRegistered') {
      await this.devices.revokeToken(token, 'DeviceNotRegistered');
      return;
    }
    this.logger.warn(`Expo push error for token ${token.slice(0, 24)}…: ${code ?? 'unknown'} ${message ?? ''}`);
  }

  private async mark(pushId: string, status: string, error: string | null) {
    await this.db
      .update(pushNotifications)
      .set({ status, lastError: error, updatedAt: new Date(), ...(status === 'sent' ? { sentAt: new Date() } : {}) })
      .where(eq(pushNotifications.id, pushId));
  }

  /** Housekeeping: re-enqueue rows that were inserted while the queue was down. */
  async resweepPending(limit = 200) {
    const stale = new Date(Date.now() - 5 * 60_000);
    const rows = await this.db
      .select({ id: pushNotifications.id, data: pushNotifications.data })
      .from(pushNotifications)
      .where(and(eq(pushNotifications.status, 'pending'), lt(pushNotifications.updatedAt, stale), isNull(pushNotifications.sentAt)))
      .limit(limit);
    if (!rows.length) return 0;
    const ids = rows.map((r) => r.id);
    await this.db.update(pushNotifications).set({ updatedAt: new Date() }).where(inArray(pushNotifications.id, ids));
    for (const r of rows) {
      const type = String(((r.data ?? {}) as { type?: string }).type ?? 'offer');
      await this.enqueue(r.id, type);
    }
    return rows.length;
  }
}
