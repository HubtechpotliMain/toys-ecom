import { Injectable, NotFoundException } from '@nestjs/common';
import { SupportRepository } from './support.repository';

@Injectable()
export class SupportService {
  constructor(private readonly repo: SupportRepository) {}

  async createTicket(data: { userId?: string; email?: string; subject: string; message: string }) {
    const ticketNumber = `TKT-${Date.now()}`;
    const ticketEmail = data.email ?? '';
    const [ticket] = await this.repo.createTicket({ ticketNumber, userId: data.userId, email: ticketEmail, subject: data.subject });
    await this.repo.addMessage({ ticketId: ticket!.id, senderType: data.userId ? 'user' : 'guest', senderId: data.userId, message: data.message });
    return ticket;
  }

  listUserTickets(userId: string) { return this.repo.listByUser(userId); }
  listAll() { return this.repo.listAll(); }

  async listAllAdmin(q?: string) {
    const rows = await this.repo.listAll();
    const filtered = q
      ? rows.filter((t) =>
          t.subject.toLowerCase().includes(q.toLowerCase()) ||
          t.email.toLowerCase().includes(q.toLowerCase()) ||
          t.ticketNumber.toLowerCase().includes(q.toLowerCase()),
        )
      : rows;
    return filtered.map((t) => ({
      id: t.id,
      ticketNumber: t.ticketNumber,
      subject: t.subject,
      customerName: t.email,
      status: t.status,
      priority: t.priority,
      createdAt: t.createdAt.toISOString(),
    }));
  }

  /**
   * `requestingUserId` scopes ownership: a customer may only read their own
   * ticket. Pass `undefined` for admin-context callers (already gated by
   * @AdminOnly()/@RequirePermissions on the controller) to skip the check.
   */
  async getTicket(id: string, requestingUserId?: string) {
    const [t] = await this.repo.findTicket(id);
    if (!t) throw new NotFoundException('Ticket not found');
    if (requestingUserId && t.userId !== requestingUserId) {
      throw new NotFoundException('Ticket not found');
    }
    const messages = await this.repo.getMessages(id);
    return { ...t, messages };
  }

  async reply(ticketId: string, senderType: string, senderId: string | undefined, message: string) {
    if (senderType === 'user') {
      const [t] = await this.repo.findTicket(ticketId);
      if (!t || t.userId !== senderId) throw new NotFoundException('Ticket not found');
    }
    return this.repo.addMessage({ ticketId, senderType, senderId, message });
  }

  async updateStatus(id: string, status: string) {
    const [t] = await this.repo.updateTicket(id, { status });
    if (!t) throw new NotFoundException('Ticket not found');
    return t;
  }
}
