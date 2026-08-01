import { Injectable } from '@nestjs/common';
import type { ResolvedCatalogRules } from '@repo/types';
import { PimRepository } from './pim.repository';

/**
 * Resolves declarative catalog rules for a product context.
 * No UI hardcoding — Ride On / RC / Soft Toy requirements live in `catalog_rules`.
 */
@Injectable()
export class CatalogRulesService {
  constructor(private readonly repo: PimRepository) {}

  async resolve(input: {
    categoryId?: string | null;
    productTypeId?: string | null;
    brandId?: string | null;
  }): Promise<ResolvedCatalogRules> {
    const rules = await this.repo.listActiveRulesMatching(input);
    const requiredAttributes = new Set<string>();
    const requiredContentSections = new Set<string>();
    const requiredComplianceFields = new Set<string>();
    const requiredMediaRoles = new Set<string>();
    let defaultTemplateId: string | null = null;
    let minSeoScore: number | null = null;
    let minOverallScore: number | null = null;
    const appliedRuleCodes: string[] = [];

    for (const r of rules) {
      appliedRuleCodes.push(r.code);
      for (const a of (r.requiredAttributes as string[]) ?? []) requiredAttributes.add(a);
      for (const s of (r.requiredContentSections as string[]) ?? []) requiredContentSections.add(s);
      for (const c of (r.requiredComplianceFields as string[]) ?? []) requiredComplianceFields.add(c);
      for (const m of (r.requiredMediaRoles as string[]) ?? []) requiredMediaRoles.add(m);
      if (r.defaultTemplateId && !defaultTemplateId) defaultTemplateId = r.defaultTemplateId;
      if (r.minSeoScore != null && (minSeoScore == null || r.minSeoScore > minSeoScore)) minSeoScore = r.minSeoScore;
      if (r.minOverallScore != null && (minOverallScore == null || r.minOverallScore > minOverallScore)) {
        minOverallScore = r.minOverallScore;
      }
    }

    return {
      requiredAttributes: [...requiredAttributes],
      requiredContentSections: [...requiredContentSections],
      requiredComplianceFields: [...requiredComplianceFields],
      requiredMediaRoles: [...requiredMediaRoles],
      defaultTemplateId,
      minSeoScore,
      minOverallScore,
      appliedRuleCodes,
    };
  }
}
