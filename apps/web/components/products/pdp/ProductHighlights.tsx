import { Check } from 'lucide-react';
import type { PdpContent } from '@repo/types';
import { splitLead } from './utils';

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
 * On phones it shares the "About this toy" white band with the quick facts
 * (ProductPageLayout); the marker is a plain green check, not a filled yellow
 * disc — yellow is kept for the Buy button.
 */
export function ProductHighlights({ items }: ProductHighlightsProps) {
  if (!items?.length) return null;

  return (
    <section aria-labelledby="product-highlights">
      <h2
        id="product-highlights"
        className="mb-3 text-base font-semibold text-surface-ink lg:mb-4 lg:text-xs lg:uppercase lg:tracking-[0.1em] lg:text-surface-ink-muted"
      >
        Highlights
      </h2>
      <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {items.map((item) => {
          // Most highlights arrive as one string, "Short point – explanation"
          // or "Short point: explanation", with no separate description. The
          // point scans in semibold, the explanation reads quieter, and a line
          // with neither shape stays at normal weight rather than all-bold.
          const [lead, rest] = item.description ? [item.title, null] : splitLead(item.title);
          const detail = item.description ?? rest;
          return (
            <li key={item.title} className="flex gap-2.5 text-sm leading-relaxed">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.5} aria-hidden />
              <span className="min-w-0">
                <span className={detail ? 'font-semibold text-surface-ink' : 'text-surface-ink'}>{lead}</span>
                {detail ? <span className="text-surface-ink-muted"> – {detail}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
