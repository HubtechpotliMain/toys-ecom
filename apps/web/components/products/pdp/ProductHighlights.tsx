import { Check } from 'lucide-react';
import type { PdpContent } from '@repo/types';

interface ProductHighlightsProps {
  items: NonNullable<PdpContent['highlights']>;
}

/**
 * Product highlights.
 *
 * Four bordered, shadowed cards for four short phrases was the single loudest
 * "AI template" tell on the page — a card is a grouping device, and there was
 * nothing here to group. A two-column list with a restrained marker carries
 * exactly the same information and lets the product photography stay the
 * loudest thing in the column.
 *
 * On phones the whole list sits in ONE white card (never a card per item), so
 * it matches the other blocks on the cream page; desktop stays a bare list.
 */
export function ProductHighlights({ items }: ProductHighlightsProps) {
  if (!items?.length) return null;

  return (
    <section
      aria-labelledby="product-highlights"
      className="rounded-2xl border border-surface-ink/8 bg-white p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0"
    >
      <h2
        id="product-highlights"
        className="mb-3 text-sm font-bold text-surface-ink lg:mb-4 lg:text-xs lg:font-semibold lg:uppercase lg:tracking-[0.1em] lg:text-surface-ink-muted"
      >
        Product highlights
      </h2>
      <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.title} className="flex gap-2.5">
            <span
              className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-spark-500 text-surface-ink"
              aria-hidden
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            <span className="min-w-0">
              <span className="text-sm font-medium leading-snug text-surface-ink">{item.title}</span>
              {item.description ? (
                <span className="block text-sm leading-relaxed text-surface-ink-muted">
                  {item.description}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
