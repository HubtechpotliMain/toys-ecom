import type { PdpContent } from '@repo/types';

interface ProductDevelopmentBenefitsProps {
  items: NonNullable<PdpContent['developmentBenefits']>;
}

/**
 * Developmental value, only ever from product data.
 *
 * A plain list, two columns from sm. The titles used to be forced to uppercase
 * with letter-spacing, each behind its own yellow rule — on a phone that was a
 * column of shouting two-line labels and six yellow bars, decoration competing
 * with the Buy button. Most entries are a short title with no description, so
 * a quiet dot and sentence case is all they need; a description, when present,
 * sits under its title.
 */
export function ProductDevelopmentBenefits({ items }: ProductDevelopmentBenefitsProps) {
  if (!items?.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Grows with play</h2>
      <ul className="grid max-w-4xl gap-x-10 gap-y-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.title} className="flex gap-2.5 text-sm leading-relaxed">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-surface-ink/40" aria-hidden />
            <span className="min-w-0">
              <span className="font-medium text-surface-ink">{item.title}</span>
              {item.description ? (
                <span className="block text-surface-ink-muted">{item.description}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
