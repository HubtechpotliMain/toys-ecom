import { Injectable } from '@nestjs/common';
import { QualityRepository } from '../quality.repository';

/**
 * Contract testing registry — validates consumer/provider expectations.
 * Schemas stored in DB; CI runs structural checks and reports status here.
 */
@Injectable()
export class ContractEngineService {
  constructor(private readonly repo: QualityRepository) {}

  list() {
    return this.repo.listContracts();
  }

  async validate(slug: string, payload: Record<string, unknown>) {
    const contracts = await this.repo.listContracts();
    const contract = contracts.find((c) => c.slug === slug);
    if (!contract) {
      return { slug, status: 'missing' as const, ok: false };
    }

    const schema = contract.schema as {
      endpoints?: string[];
      requiredFields?: string[];
      events?: string[];
    };

    const errors: string[] = [];
    if (schema.requiredFields?.length) {
      for (const field of schema.requiredFields) {
        if (!(field in payload) && !this.hasNested(payload, field)) {
          errors.push(`missing_field:${field}`);
        }
      }
    }

    const status = errors.length ? 'failed' : 'passed';
    await this.repo.updateContractStatus(slug, status);
    return { slug, status, ok: errors.length === 0, errors, contract };
  }

  async validateAll(samples: Record<string, Record<string, unknown>>) {
    const contracts = await this.list();
    const results = [];
    for (const c of contracts) {
      const sample = samples[c.slug] ?? {};
      results.push(await this.validate(c.slug, sample));
    }
    return {
      total: results.length,
      passed: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }

  private hasNested(obj: Record<string, unknown>, path: string): boolean {
    const parts = path.split('.');
    let cur: unknown = obj;
    for (const p of parts) {
      if (!cur || typeof cur !== 'object' || !(p in (cur as object))) return false;
      cur = (cur as Record<string, unknown>)[p];
    }
    return true;
  }
}
