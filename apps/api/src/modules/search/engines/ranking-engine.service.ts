import { Injectable } from '@nestjs/common';
import { SearchRepository } from '../search.repository';

export interface SearchRuleRow {
  id: string;
  ruleType: string;
  queryPattern: string | null;
  entityType: string | null;
  entityId: string | null;
  boostScore: number;
  sortOrder: number;
  isActive: boolean;
}

@Injectable()
export class RankingEngineService {
  constructor(private readonly repo: SearchRepository) {}

  listRules() {
    return this.repo.listRules();
  }

  createRule(data: Record<string, unknown>) {
    return this.repo.upsertRule(data as never);
  }

  updateRule(id: string, data: Record<string, unknown>) {
    return this.repo.updateRule(id, data as never);
  }

  deleteRule(id: string) {
    return this.repo.deleteRule(id);
  }

  /** Apply pin/hide/boost rules to product ID list after Meilisearch returns hits */
  applyRules(
    query: string,
    productIds: string[],
    rules: SearchRuleRow[],
  ): string[] {
    const qLower = query.toLowerCase();
    const now = new Date();

    const active = rules.filter((r) => {
      if (!r.isActive) return false;
      if (r.queryPattern && !qLower.includes(r.queryPattern.toLowerCase())) return false;
      return true;
    });

    const hidden = new Set(
      active
        .filter((r) => r.ruleType === 'hide' && r.entityId)
        .map((r) => r.entityId!),
    );

    const pinned = active
      .filter((r) => r.ruleType === 'pin' && r.entityId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => r.entityId!);

    const boosted = new Set(
      active
        .filter((r) => r.ruleType === 'boost' && r.entityId)
        .map((r) => r.entityId!),
    );

    const filtered = productIds.filter((id) => !hidden.has(id));

    const pinnedPresent = pinned.filter((id) => filtered.includes(id));
    const rest = filtered.filter((id) => !pinnedPresent.includes(id));

    // Boost: move boosted items toward front (after pinned)
    const boostedItems = rest.filter((id) => boosted.has(id));
    const normalItems = rest.filter((id) => !boosted.has(id));

    return [...pinnedPresent, ...boostedItems, ...normalItems];
  }
}
