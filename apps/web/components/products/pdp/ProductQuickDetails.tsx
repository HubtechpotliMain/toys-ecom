import type { PDPView } from '@repo/types';
import { formatAgeRangeMonths } from '@/lib/format-age';

interface QuickDetailItem {
  label: string;
  value: string;
}

function ageLabel(min: number | null, max: number | null): string | null {
  // Bounds are stored in months.
  return formatAgeRangeMonths(min, max, { style: 'pdp' });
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
    // The white band around it comes from ProductPageLayout; on large screens
    // it is the original hairline-ruled grid under the gallery.
    <section aria-labelledby="pdp-quick-details" className="lg:border-y lg:border-surface-ink/8 lg:py-5">
      <h2 id="pdp-quick-details" className="mb-3 text-base font-semibold text-surface-ink lg:sr-only">
        About this toy
      </h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:gap-x-8 lg:gap-y-4">
        {items.slice(0, 6).map((item) => (
          <div key={item.label}>
            <dt className="text-xs text-surface-ink-muted">{item.label}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-surface-ink">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
