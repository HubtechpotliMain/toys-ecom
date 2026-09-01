import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { cashfreeWebhooks, createDatabase, paymentLogs, transactions } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class PaymentsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  createTransaction(d: typeof transactions.$inferInsert) { return this.db.insert(transactions).values(d).returning(); }
  findTransaction(id: string) { return this.db.select().from(transactions).where(eq(transactions.id, id)).limit(1); }

  /** Returns the most recent transaction for an order (any status). */
  findByOrder(orderId: string) {
    return this.db.select().from(transactions).where(eq(transactions.orderId, orderId)).orderBy(desc(transactions.createdAt)).limit(1);
  }

  /** Returns the most recent captured (paid) transaction for an order. */
  findCapturedByOrder(orderId: string) {
    return this.db.select().from(transactions)
      .where(eq(transactions.orderId, orderId))
      .orderBy(desc(transactions.createdAt))
      .limit(1);
  }

  findByCashfreeOrder(id: string) { return this.db.select().from(transactions).where(eq(transactions.cashfreeOrderId, id)).limit(1); }
  updateTransaction(id: string, d: Partial<typeof transactions.$inferInsert>) { return this.db.update(transactions).set({ ...d, updatedAt: new Date() }).where(eq(transactions.id, id)).returning(); }
  logPayment(d: typeof paymentLogs.$inferInsert) { return this.db.insert(paymentLogs).values(d); }
  saveWebhook(d: typeof cashfreeWebhooks.$inferInsert) { return this.db.insert(cashfreeWebhooks).values(d).returning(); }
  findWebhook(eventId: string) { return this.db.select().from(cashfreeWebhooks).where(eq(cashfreeWebhooks.eventId, eventId)).limit(1); }

  /**
   * Marks a webhook as fully handled.
   *
   * The `processed_at` column already existed but was never written, and the
   * duplicate check only tested for the row's existence — so a webhook whose
   * processing threw part-way (confirmPaidOrder, inventory commit, a provider
   * hiccup) left a row behind that made Cashfree's retry look like a duplicate.
   * The retry was then dropped and the payment was never applied. Recording
   * completion separately from receipt is what makes those retries work.
   */
  markWebhookProcessed(eventId: string) {
    return this.db
      .update(cashfreeWebhooks)
      .set({ processedAt: new Date() })
      .where(eq(cashfreeWebhooks.eventId, eventId));
  }
}
