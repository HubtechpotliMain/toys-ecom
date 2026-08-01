import { Injectable } from '@nestjs/common';
import type { DynamicFormField, DynamicFormGroup, DynamicFormSchema } from '@repo/types';
import { PimRepository } from './pim.repository';

/**
 * Resolves the dynamic product form for a given (category, productType, brand).
 * Chain: Category → ProductType → type set + brand-aware set(s) → grouped fields.
 * Nothing is hardcoded per category — all driven by attribute sets.
 */
@Injectable()
export class DynamicFormService {
  constructor(private readonly repo: PimRepository) {}

  async resolveForm(input: { categoryId?: string; productTypeId?: string; brandId?: string; productId?: string }): Promise<DynamicFormSchema> {
    let typeId = input.productTypeId ?? null;
    if (!typeId && input.categoryId) {
      typeId = await this.repo.getProductTypeForCategory(input.categoryId);
    }

    // Candidate sets: type set(s) + brand-scoped sets (if brand given)
    const setIds: string[] = [];
    if (typeId) {
      const typeSets = await this.repo.getSetsForType(typeId);
      setIds.push(...typeSets.map((s) => s.id));
    }

    // Brand-aware sets: sets that have brand scoping and match this brand
    const allSets = await this.repo.listAttributeSets();
    const scoped = allSets.filter((s) => !typeId || s.productTypeId !== typeId);
    const brandLinks = await this.repo.getSetBrandIds(scoped.map((s) => s.id));
    if (input.brandId) {
      const matchedSetIds = new Set(brandLinks.filter((b) => b.brandId === input.brandId).map((b) => b.attributeSetId));
      for (const s of scoped) {
        if (matchedSetIds.has(s.id)) setIds.push(s.id);
      }
    }

    // Load members + options
    const groupMap = new Map<string, DynamicFormGroup>();
    const seen = new Set<string>();
    const attributeIds: string[] = [];

    const membersBySet: Array<{ setId: string; members: Awaited<ReturnType<PimRepository['getSetAttributes']>> }> = [];
    for (const setId of setIds) {
      membersBySet.push({ setId, members: await this.repo.getSetAttributes(setId) });
    }
    for (const { members } of membersBySet) {
      for (const m of members) attributeIds.push(m.attribute.id);
    }
    const options = await this.repo.getAttributeOptions([...new Set(attributeIds)]);
    const optionsByAttr = new Map<string, string[]>();
    for (const o of options) {
      const arr = optionsByAttr.get(o.attributeId) ?? [];
      arr.push(o.value);
      optionsByAttr.set(o.attributeId, arr);
    }

    // Existing values (edit mode)
    const existingValues = new Map<string, unknown>();
    if (input.productId) {
      const rows = await this.repo.getAttributeValuesForProduct(input.productId);
      for (const r of rows) {
        existingValues.set(r.attributeId, r.valueText ?? r.valueNumber ?? r.valueBoolean ?? r.valueJson ?? null);
      }
    }

    for (const { members } of membersBySet) {
      for (const m of members) {
        if (seen.has(m.attribute.id)) continue;
        seen.add(m.attribute.id);
        const group = m.group ?? { code: 'general', name: 'General', sortOrder: 0, id: '' };
        if (!groupMap.has(group.code)) {
          groupMap.set(group.code, { code: group.code, name: group.name, sortOrder: group.sortOrder, fields: [] });
        }
        const field: DynamicFormField = {
          attributeId: m.attribute.id,
          code: m.attribute.code,
          label: m.attribute.name,
          dataType: (m.member.dataType as DynamicFormField['dataType']) ?? 'text',
          group: group.code,
          required: m.member.required,
          unit: m.member.unit ?? null,
          options: optionsByAttr.get(m.attribute.id) ?? [],
          variantAxis: m.member.variantAxis,
          sortOrder: m.member.sortOrder,
          value: existingValues.get(m.attribute.id),
        };
        groupMap.get(group.code)!.fields.push(field);
      }
    }

    const groups = [...groupMap.values()].sort((a, b) => a.sortOrder - b.sortOrder);
    for (const g of groups) g.fields.sort((a, b) => a.sortOrder - b.sortOrder);

    return { productTypeId: typeId, attributeSetIds: setIds, groups };
  }
}
