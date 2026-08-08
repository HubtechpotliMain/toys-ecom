interface ProductFaqsSectionProps {
  faqs: Array<{ question: string; answer: string }>;
}

export function ProductFaqsSection({ faqs }: ProductFaqsSectionProps) {
  if (!faqs.length) return null;

  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-bold text-surface-ink">Frequently asked questions</h2>
      <div className="divide-y divide-surface-ink/10 border-t border-surface-ink/10">
        {faqs.map((faq, i) => (
          <details key={i} className="group px-1 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-surface-ink">
              {faq.question}
              <span className="ml-3 shrink-0 text-surface-ink-muted transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-surface-ink-muted">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
