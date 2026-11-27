import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { QueueService } from '../../../queue/queue.module';
import { OrderNotificationService } from '../../notifications/order-notification.service';
import { SHIPMENT_NOTIFICATION_KINDS, type ShipmentNotificationKind } from '../../notifications/shipment-status-notification';
import { pruneIdempotencyKeys } from './idempotency';
import { ManualShipmentRepository } from './manual-shipment.repository';
import { ManualShippingFlag } from './manual-shipping.flag';

const SWEEP_INTERVAL_MS = 60_000;
/** A pending row this old has lost its queue job (Redis down, crash after commit). */
const SWEEP_AFTER_MS = 60_000;
const MAX_ATTEMPTS = 3;
const PRUNE_EVERY = 60 * 24; // sweeps ≈ once a day

/**
 * Drains shipment_notification_outbox. Rows are written in the same
 * transaction as the shipment update; this worker sends them after commit.
 *
 * Claim-first (pending → sending in one conditional UPDATE), so the BullMQ job,
 * the sweeper and a second instance can never send the same row twice. A
 * failure goes back to pending up to three attempts, then stays failed and
 * visible to staff.
 */
@Injectable()
export class ManualShipmentNotifierService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ManualShipmentNotifierService.name);
  private timer: NodeJS.Timeout | null = null;
  private sweeps = 0;

  constructor(
    private readonly repo: ManualShipmentRepository,
    private readonly queue: QueueService,
    private readonly notifications: OrderNotificationService,
    private readonly flag: ManualShippingFlag,
  ) {}

  onModuleInit() {
    this.queue.registerWorker<{ outboxId?: string }>(QUEUE_NAMES.SHIPMENT_NOTIFY, async (job) => {
      if (job.name !== 'send' || !job.data.outboxId) return;
      await this.send(job.data.outboxId);
    });
    if (!this.queue.consumesJobs) return;
    this.timer = setInterval(() => void this.sweep().catch((e) => this.logger.error(`SHIPMENT_OUTBOX_SWEEP_FAILED ${e instanceof Error ? e.message : String(e)}`)), SWEEP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep() {
    // Off means the tables may not even exist yet (a skipped migration): touch nothing.
    if (!(await this.flag.enabled())) return 0;
    const due = await this.repo.dueOutbox(SWEEP_AFTER_MS, 25);
    for (const row of due) {
      if (row.status === 'sending') await this.repo.releaseStuckOutbox(row.id);
      else await this.send(row.id);
    }
    this.sweeps += 1;
    if (this.sweeps % PRUNE_EVERY === 0) await pruneIdempotencyKeys(this.repo.db).catch(() => undefined);
    return due.length;
  }

  /** Sends one outbox row at most once. Returns what happened, for logs and tests. */
  async send(outboxId: string): Promise<'sent' | 'skipped' | 'retry' | 'failed' | 'claimed_elsewhere'> {
    const row = await this.repo.claimOutbox(outboxId);
    if (!row) return 'claimed_elsewhere';
    const kind = row.kind as ShipmentNotificationKind;
    if (!(SHIPMENT_NOTIFICATION_KINDS as readonly string[]).includes(kind)) {
      await this.repo.finishOutbox(row.id, 'skipped', `unknown kind ${row.kind}`);
      return 'skipped';
    }
    const p = (row.payload ?? {}) as { partner?: string; awb?: string; trackingUrl?: string | null; message?: string };
    try {
      const outcome = await this.notifications.sendShipmentStatus(row.orderId, kind, {
        partner: p.partner ?? null,
        awb: p.awb ?? null,
        trackingUrl: p.trackingUrl ?? null,
        message: p.message ?? null,
      });
      const skipped = String(outcome).startsWith('skipped');
      await this.repo.finishOutbox(row.id, skipped ? 'skipped' : 'sent', skipped ? String(outcome) : null);
      this.logger.log(`SHIPMENT_NOTIFY outbox=${row.id} order=${row.orderId} kind=${kind} result=${outcome}`);
      return skipped ? 'skipped' : 'sent';
    } catch (err) {
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 400);
      const final = row.attempts >= MAX_ATTEMPTS;
      await this.repo.finishOutbox(row.id, final ? 'failed' : 'pending', message);
      this.logger.warn(`SHIPMENT_NOTIFY_FAILED outbox=${row.id} order=${row.orderId} attempt=${row.attempts} final=${final}`);
      return final ? 'failed' : 'retry';
    }
  }
}
