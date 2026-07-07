import { Injectable } from '@nestjs/common';
import { PlmGovernanceRepository } from './plm-governance.repository';

@Injectable()
export class ProductActivityService {
  constructor(private readonly repo: PlmGovernanceRepository) {}

  async forProduct(productId: string, limit = 50) {
    const [workflow, changes, audit] = await Promise.all([
      this.repo.listWorkflowEvents(productId, limit),
      this.repo.listEntityChanges(productId, limit, 0),
      this.repo.listAuditForProduct(productId, limit),
    ]);

    const items = [
      ...workflow.map((w) => ({
        id: w.id,
        type: 'workflow' as const,
        action: w.action,
        summary: `${w.fromStatus ?? '—'} → ${w.toStatus}`,
        notes: w.notes,
        actorId: w.actorId,
        createdAt: w.createdAt.toISOString(),
      })),
      ...changes.map((c) => ({
        id: c.id,
        type: 'change' as const,
        action: c.changeType,
        summary: 'Field changes',
        notes: null,
        actorId: c.changedBy,
        createdAt: c.createdAt.toISOString(),
      })),
      ...audit.map((a) => ({
        id: a.id,
        type: 'audit' as const,
        action: a.action,
        summary: a.action,
        notes: null,
        actorId: a.adminUserId,
        createdAt: a.createdAt.toISOString(),
      })),
    ];

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }
}
