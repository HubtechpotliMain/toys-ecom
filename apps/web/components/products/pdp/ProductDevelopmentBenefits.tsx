import type { PdpContent } from '@repo/types';

interface ProductDevelopmentBenefitsProps {
  items: NonNullable<PdpContent['developmentBenefits']>;
}

/**
 * Developmental value, only ever from product data.
 *
 * Two entries used to sit in a three-column grid, leaving a third of the row
 * blank across the full page width. The grid now caps at two columns and the
 * section is width-limited, so two items read as a deliberate pair rather than
 * a row that failed to fill.
 */
export function ProductDevelopmentBenefits({ items }: ProductDevelopmentBenefitsProps) {
  if (!items?.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Grows with play</h2>
      <div className="grid max-w-4xl gap-x-10 gap-y-6 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.title} className="border-l-2 border-spark-500 py-0.5 pl-4">
            {/* Sentence case. The titles used to be forced to uppercase with
                letter-spacing, which on a phone turned every benefit into a
                shouting two-line label. */}
            <p className="text-sm font-semibold text-surface-ink">{item.title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-surface-ink-muted">{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
