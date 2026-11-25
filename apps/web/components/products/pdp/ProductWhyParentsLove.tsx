import { Check } from 'lucide-react';
import { splitLead } from './utils';

interface ProductWhyParentsLoveProps {
  highlights: string[];
}

/**
 * Why parents love it — editorial copy from the product's content, shown as a
 * plain checked list on the cream page.
 *
 * It used to add "Based on N parent reviews" whenever the product had reviews.
 * These lines are written product content, not a summary of those reviews, so
 * that sentence claimed a source the list does not have. The real reviews have
 * their own section further down.
 */
export function ProductWhyParentsLove({ highlights }: ProductWhyParentsLoveProps) {
  if (!highlights.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Why parents love it</h2>
      <ul className="grid max-w-4xl gap-x-10 gap-y-2.5 sm:grid-cols-2">
        {highlights.map((h) => {
          // Most lines are written "Short point – explanation" (or with a
          // colon). Setting the short point in semibold lets a parent scan the
          // list in seconds.
          const [lead, rest] = splitLead(h);
          return (
            <li key={h} className="flex gap-2.5 text-sm leading-relaxed text-surface-ink">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.5} aria-hidden />
              <span className="min-w-0">
                {rest ? (
                  <>
                    <span className="font-semibold">{lead}</span>
                    <span className="text-surface-ink-muted"> – {rest}</span>
                  </>
                ) : (
                  h
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
