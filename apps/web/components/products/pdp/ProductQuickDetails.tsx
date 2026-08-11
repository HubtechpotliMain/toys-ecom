import type { PDPView } from '@repo/types';

interface QuickDetailItem {
  label: string;
  value: string;
  emoji: string;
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

export function ProductQuickDetails({ product }: ProductQuickDetailsProps) {
  const items: QuickDetailItem[] = [];

  const age = ageLabel(product.general.ageMin, product.general.ageMax);
  if (age) items.push({ label: 'Age', value: age, emoji: '👶' });

  const battery = extractAttribute(product.attributes, 'battery', 'battery_type', 'requires_battery', 'battery_required');
  if (battery) items.push({ label: 'Battery', value: battery, emoji: '🔋' });

  const material = extractAttribute(product.attributes, 'material', 'primary_material', 'body_material');
  if (material) items.push({ label: 'Material', value: material, emoji: '🧱' });

  const skill = extractAttribute(product.attributes, 'skill', 'skill_development', 'learning_skill');
  if (skill) items.push({ label: 'Skill', value: skill, emoji: '🧠' });

  const category = product.general.category?.name;
  if (category && items.length < 5) items.push({ label: 'Category', value: category, emoji: '🏷️' });

  const assemblyAttr = extractAttribute(product.attributes, 'assembly', 'assembly_required');
  if (assemblyAttr && items.length < 5) items.push({ label: 'Assembly', value: assemblyAttr, emoji: '🔧' });

  if (items.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-surface-ink/8 bg-surface-ink/8 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-0.5 bg-white p-3">
          <span className="text-xs font-medium uppercase tracking-wide text-surface-ink-muted">
            {item.emoji} {item.label}
          </span>
          <span className="text-sm font-semibold text-surface-ink">{item.value}</span>
        </div>
      ))}
    </div>
  );
}
