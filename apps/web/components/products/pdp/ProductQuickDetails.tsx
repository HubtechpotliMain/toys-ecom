import type { PDPView } from '@repo/types';

interface QuickDetailItem {
  label: string;
  value: string;
}

function ageLabel(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return `${min}–${max} Years`;
  if (min !== null) return `${min}+ Years`;
  return `Up to ${max} Years`;
}

function extractAttribute(attributes: PDPView['attributes'], ...codes: string[]): string | null {
  for (const code of codes) {
    const attr = attributes.find(
      (a) => a.code.toLowerCase() === code.toLowerCase() || a.label.toLowerCase().includes(code.toLowerCase()),
    );
    if (attr && attr.value) {
      const v = String(attr.value);
      if (v && v !== 'null' && v !== 'undefined') return v;
    }
  }
  return null;
}

interface ProductQuickDetailsProps {
  product: PDPView;
}

/**
 * At-a-glance facts, straight from product data.
 *
 * Rendered as a plain label/value grid rather than a bordered card matrix: on a
 * product carrying only one or two facts, the old grid drew a half-empty
 * bordered box with a single filled cell, which reads as a broken layout. It
 * also no longer opens with emoji — an emoji per row was decoration competing
 * with the value it labelled.
 */
export function ProductQuickDetails({ product }: ProductQuickDetailsProps) {
  const items: QuickDetailItem[] = [];

  const age = ageLabel(product.general.ageMin, product.general.ageMax);
  if (age) items.push({ label: 'Age', value: age });

  const battery = extractAttribute(product.attributes, 'battery', 'battery_type', 'requires_battery', 'battery_required');
  if (battery) items.push({ label: 'Battery', value: battery });

  const material = extractAttribute(product.attributes, 'material', 'primary_material', 'body_material');
  if (material) items.push({ label: 'Material', value: material });

  const skill = extractAttribute(product.attributes, 'skill', 'skill_development', 'learning_skill');
  if (skill) items.push({ label: 'Skill', value: skill });

  const assemblyAttr = extractAttribute(product.attributes, 'assembly', 'assembly_required');
  if (assemblyAttr) items.push({ label: 'Assembly', value: assemblyAttr });

  const category = product.general.category?.name;
  if (category && items.length < 6) items.push({ label: 'Category', value: category });

  // One lonely fact is not a summary — the specifications table already carries
  // it, and a single-cell grid looks like a rendering failure.
  if (items.length < 2) return null;

  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-y border-surface-ink/8 py-5 sm:grid-cols-3">
      {items.slice(0, 6).map((item) => (
        <div key={item.label}>
          <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-surface-ink-muted">
            {item.label}
          </dt>
          <dd className="mt-1 text-sm font-medium text-surface-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
