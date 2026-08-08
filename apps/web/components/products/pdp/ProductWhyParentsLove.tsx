import { Heart } from 'lucide-react';

interface ProductWhyParentsLoveProps {
  highlights: string[];
  reviewCount: number;
}

export function ProductWhyParentsLove({ highlights, reviewCount }: ProductWhyParentsLoveProps) {
  if (!highlights.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-surface-ink">
        <Heart className="h-4 w-4 text-joy-600" aria-hidden /> Why parents love it
      </h2>
      {reviewCount > 0 && (
        <p className="text-sm text-surface-ink-muted">Based on {reviewCount} parent reviews</p>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {highlights.map((h) => (
          <li key={h} className="flex gap-2 text-sm text-surface-ink">
            <span className="text-forest-600">✓</span> {h}
          </li>
        ))}
      </ul>
    </section>
  );
}
