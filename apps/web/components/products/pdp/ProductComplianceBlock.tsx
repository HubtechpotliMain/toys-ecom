import type { ProductCompliance } from '@repo/types';

interface ProductComplianceBlockProps {
  compliance: ProductCompliance | null;
}

export function ProductComplianceBlock({ compliance }: ProductComplianceBlockProps) {
  if (!compliance) return null;

  const ageWarning =
    typeof compliance.extra?.ageWarning === 'string' ? compliance.extra.ageWarning : null;

  const rows: Array<{ label: string; value: string | null | undefined }> = [
    { label: 'Manufacturer', value: compliance.manufacturer },
    { label: 'Country of origin', value: compliance.countryOfOrigin },
    { label: 'Importer', value: compliance.importer },
    { label: 'BIS certification', value: compliance.bisNumber },
    { label: 'Warranty', value: compliance.warranty },
    { label: 'Age warning', value: ageWarning ?? compliance.safetyWarning },
  ].filter((r) => r.value);

  if (!rows.length) return null;

  return (
    <section className="space-y-3 text-sm">
      <h2 className="font-display text-lg font-bold text-surface-ink">Safety &amp; Care</h2>
      <dl className="grid gap-x-8 gap-y-3 border-t border-surface-ink/10 pt-3 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="text-xs font-medium uppercase tracking-wide text-surface-ink-muted">{r.label}</dt>
            <dd className="mt-0.5 text-surface-ink">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
