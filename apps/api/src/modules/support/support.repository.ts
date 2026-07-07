import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { createDatabase, supportTickets, ticketMessages } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SupportRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  createTicket(d: typeof supportTickets.$inferInsert) { return this.db.insert(supportTickets).values(d).returning(); }
  findTicket(id: string) { return this.db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1); }
  listByUser(userId: string) { return this.db.select().from(supportTickets).where(eq(supportTickets.userId, userId)).orderBy(desc(supportTickets.createdAt)); }
  listAll() { return this.db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)); }
  updateTicket(id: string, d: Partial<typeof supportTickets.$inferInsert>) { return this.db.update(supportTickets).set({ ...d, updatedAt: new Date() }).where(eq(supportTickets.id, id)).returning(); }
  addMessage(d: typeof ticketMessages.$inferInsert) { return this.db.insert(ticketMessages).values(d).returning(); }
  getMessages(ticketId: string) { return this.db.select().from(ticketMessages).where(eq(ticketMessages.ticketId, ticketId)).orderBy(ticketMessages.createdAt); }
}
