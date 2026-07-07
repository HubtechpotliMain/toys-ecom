import { Injectable } from '@nestjs/common';
import type { LoyaltyBalance, LoyaltyTransaction } from '@repo/types';
import { LoyaltyRepository } from './loyalty.repository';

@Injectable()
export class LoyaltyService {
  constructor(private readonly repo: LoyaltyRepository) {}

  async ensureAccount(userId: string) {
    const [existing] = await this.repo.findByUser(userId);
    if (existing) return existing;
    const [created] = await this.repo.createAccount(userId);
    return created!;
  }

  async getBalance(userId: string): Promise<LoyaltyBalance> {
    const row = await this.ensureAccount(userId);
    return {
      balance: row.balance,
      lifetimeEarned: row.lifetimeEarned,
      tier: row.tier,
    };
  }

  async listTransactions(userId: string, page = 1, limit = 20): Promise<LoyaltyTransaction[]> {
    const offset = (page - 1) * limit;
    const rows = await this.repo.listTransactions(userId, limit, offset);
    return rows.map((r) => ({
      id: r.id,
      points: r.points,
      type: r.type,
      description: r.description,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async awardForOrder(userId: string, orderId: string, orderTotal: string) {
    const total = parseFloat(orderTotal);
    const points = Math.floor(total / 100);
    if (points <= 0) return null;

    const row = await this.ensureAccount(userId);
    const lifetimeEarned = row.lifetimeEarned + points;
    const tier = LoyaltyRepository.tierForLifetime(lifetimeEarned);
    await this.repo.addTransaction({
      userId,
      points,
      type: 'earn',
      referenceType: 'order',
      referenceId: orderId,
      description: `Earned from order`,
    });
    await this.repo.updatePoints(userId, row.balance + points, lifetimeEarned, tier);
    return points;
  }
}
