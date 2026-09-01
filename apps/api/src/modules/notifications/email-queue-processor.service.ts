import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Resend } from 'resend';
import { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { AppConfigService } from '../../config/config.service';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { sendViaResend } from './resend-send';

interface EmailQueueRow {
  id: string;
  to_email: string;
  subject: string;
  body_html: string | null;
  body_text: string | null;
  attempts: number;
  max_attempts: number;
}

const POLL_INTERVAL_MS = 15_000;
const BATCH_SIZE = 20;

/**
 * Polls the `email_queue` outbox table and delivers pending rows via Resend.
 *
 * Rows land here from NotificationDispatchService (order-confirmed / payment-failed / shipment
 * updates for logged-in customers, gated by their notification preferences) and from the
 * analytics alerting engine. Without this processor those rows were written but never read —
 * customers who opted into email notifications silently never received them.
 *
 * Claiming uses `FOR UPDATE SKIP LOCKED` in a single atomic UPDATE so multiple API instances
 * (e.g. several Railway replicas) can run this poller concurrently without double-sending or
 * blocking on each other.
 */
@Injectable()
export class EmailQueueProcessorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailQueueProcessorService.name);
  private resend: Resend | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly config: AppConfigService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {
    if (config.resend.apiKey) {
      this.resend = new Resend(config.resend.apiKey);
    }
  }

  private get db() {
    return this.drizzle.db;
  }

  async onModuleInit() {
    await softModuleInit(this.logger, 'EmailQueueProcessorService', () => {
      this.interval = setInterval(() => {
        void this.processBatch().catch((err) => {
          const cause = err instanceof Error ? (err as { cause?: unknown }).cause : undefined;
          const causeMsg = cause ? ` — caused by: ${cause instanceof Error ? cause.message : JSON.stringify(cause)}` : '';
          this.logger.warn(`Email queue poll failed: ${err instanceof Error ? err.message : String(err)}${causeMsg}`);
        });
      }, POLL_INTERVAL_MS);
    });
  }

  onModuleDestroy() {
    if (this.interval) clearInterval(this.interval);
  }

  async processBatch(): Promise<{ sent: number; failed: number }> {
    if (this.running) return { sent: 0, failed: 0 }; // avoid overlapping runs if a batch is slow
    if (!this.resend) return { sent: 0, failed: 0 }; // Resend not configured — nothing to do

    this.running = true;
    try {
      const rows = (await this.db.execute(sql`
        UPDATE email_queue
        SET status = 'processing', updated_at = now()
        WHERE id IN (
          SELECT id FROM email_queue
          WHERE status = 'pending'
            AND (scheduled_at IS NULL OR scheduled_at <= now())
            AND attempts < max_attempts
          ORDER BY created_at ASC
          LIMIT ${BATCH_SIZE}
          FOR UPDATE SKIP LOCKED
        )
        RETURNING id, to_email, subject, body_html, body_text, attempts, max_attempts
      `)) as unknown as EmailQueueRow[];

      let sent = 0;
      let failed = 0;
      for (const row of rows) {
        try {
          // Throws on a Resend-rejected send, so the catch below records a real
          // failure and retries instead of marking the row `sent` for a message
          // that was never accepted.
          await sendViaResend(this.resend!, {
            from: this.config.resend.fromAddress,
            to: row.to_email,
            subject: row.subject,
            ...(row.body_html ? { html: row.body_html } : {}),
            ...(row.body_text ? { text: row.body_text } : {}),
          });
          await this.db.execute(sql`
            UPDATE email_queue
            SET status = 'sent', sent_at = now(), attempts = attempts + 1, updated_at = now()
            WHERE id = ${row.id}
          `);
          sent += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const nextAttempts = row.attempts + 1;
          const exhausted = nextAttempts >= row.max_attempts;
          // Simple linear backoff between retries so a persistently-failing send doesn't hot-loop
          // every poll cycle; exhausted rows are marked 'failed' and stop being picked up.
          await this.db.execute(sql`
            UPDATE email_queue
            SET status = ${exhausted ? 'failed' : 'pending'},
                attempts = ${nextAttempts},
                last_error = ${message.slice(0, 2000)},
                scheduled_at = now() + (${nextAttempts}::int * interval '2 minutes'),
                updated_at = now()
            WHERE id = ${row.id}
          `);
          failed += 1;
          this.logger.warn(`Email ${row.id} to ${row.to_email} failed (attempt ${nextAttempts}/${row.max_attempts}): ${message}`);
        }
      }
      if (sent || failed) {
        this.logger.log(`Email queue batch: ${sent} sent, ${failed} failed`);
      }
      return { sent, failed };
    } finally {
      this.running = false;
    }
  }
}
