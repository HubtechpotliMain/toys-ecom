interface ProductWhyParentsLoveProps {
  highlights: string[];
  reviewCount: number;
}

export function ProductWhyParentsLove({ highlights, reviewCount }: ProductWhyParentsLoveProps) {
  if (!highlights.length) return null;
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold text-surface-ink">Why parents love it</h2>
        {reviewCount > 0 && (
          <p className="text-sm text-surface-ink-muted">Based on {reviewCount} parent reviews</p>
        )}
      </div>
      <ul className="grid max-w-4xl gap-x-10 gap-y-2.5 sm:grid-cols-2">
        {highlights.map((h) => (
          <li key={h} className="flex gap-2.5 text-sm leading-relaxed text-surface-ink">
            <span className="mt-px shrink-0 text-forest-600" aria-hidden>
              ✓
            </span>
            <span className="min-w-0">{h}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
