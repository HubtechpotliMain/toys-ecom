import { ChevronDown } from 'lucide-react';

interface ProductFaqsSectionProps {
  faqs: Array<{ question: string; answer: string }>;
}

/**
 * FAQ accordion.
 *
 * Native `<details>` keeps this keyboard- and screen-reader-accessible with no
 * JavaScript, and the shared `name` makes the group exclusive (one panel open
 * at a time) in browsers that support it — degrading to independent panels
 * elsewhere, which is a fine outcome rather than a broken one. Answers stay in
 * the DOM either way, so the FAQ JSON-LD emitted by the page matches what a
 * crawler reads.
 */
export function ProductFaqsSection({ faqs }: ProductFaqsSectionProps) {
  if (!faqs.length) return null;

  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Frequently asked questions</h2>
      <div className="max-w-3xl divide-y divide-surface-ink/10 border-y border-surface-ink/10">
        {faqs.map((faq) => (
          <details key={faq.question} name="product-faq" className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-sm font-medium text-surface-ink">
              {faq.question}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-surface-ink-muted transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="pb-4 text-sm leading-relaxed text-surface-ink-muted">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
