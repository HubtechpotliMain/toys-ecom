import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, invoices } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class InvoicesRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof invoices.$inferInsert) {
    return this.db.insert(invoices).values(d).returning();
  }

  findByOrder(orderId: string) {
    return this.db.select().from(invoices).where(eq(invoices.orderId, orderId)).limit(1);
  }

  /** Repoints a legacy local-disk invoice at its durable R2 object key. */
  updatePdfUrl(id: string, pdfUrl: string) {
    return this.db.update(invoices).set({ pdfUrl }).where(eq(invoices.id, id));
  }
}
