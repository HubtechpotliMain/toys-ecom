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
 */
export function ProductHighlights({ items }: ProductHighlightsProps) {
  if (!items?.length) return null;

  return (
    <section aria-labelledby="product-highlights">
      <h2
        id="product-highlights"
        className="mb-4 text-xs font-semibold uppercase tracking-[0.1em] text-surface-ink-muted"
      >
        Product highlights
      </h2>
      <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.title} className="flex gap-2.5">
            <span
              className="mt-[0.55rem] h-1.5 w-1.5 shrink-0 rounded-full bg-spark-500"
              aria-hidden
            />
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
