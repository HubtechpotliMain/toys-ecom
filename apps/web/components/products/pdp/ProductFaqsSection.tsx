interface ProductFaqsSectionProps {
  faqs: Array<{ question: string; answer: string }>;
}

export function ProductFaqsSection({ faqs }: ProductFaqsSectionProps) {
  if (!faqs.length) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Frequently asked questions</h2>
      <div className="space-y-2">
        {faqs.map((faq, i) => (
          <details key={i} className="rounded-lg border px-4 py-3">
            <summary className="cursor-pointer font-medium">{faq.question}</summary>
            <p className="mt-2 text-sm text-muted-foreground">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
