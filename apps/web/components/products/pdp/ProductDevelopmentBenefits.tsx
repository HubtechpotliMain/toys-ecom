import type { PdpContent } from '@repo/types';

interface ProductDevelopmentBenefitsProps {
  items: NonNullable<PdpContent['developmentBenefits']>;
}

/** Slightly more playful than Highlights — a toy site earns a little more color here. */
export function ProductDevelopmentBenefits({ items }: ProductDevelopmentBenefitsProps) {
  if (!items?.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink">Grows with play</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.title} className="border-l-2 border-spark-500 pl-4 py-1">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-surface-ink">{item.title}</p>
            <p className="mt-1 text-sm text-surface-ink-muted">{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
