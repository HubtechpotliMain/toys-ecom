import { Heart } from 'lucide-react';

interface ProductWhyParentsLoveProps {
  highlights: string[];
  reviewCount: number;
}

export function ProductWhyParentsLove({ highlights, reviewCount }: ProductWhyParentsLoveProps) {
  if (!highlights.length) return null;
  return (
    <section className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Heart className="h-5 w-5 text-primary" /> Why parents love it
      </h2>
      {reviewCount > 0 && (
        <p className="text-sm text-muted-foreground">Based on {reviewCount} parent reviews</p>
      )}
      <ul className="space-y-2">
        {highlights.map((h) => (
          <li key={h} className="flex gap-2 text-sm">
            <span className="text-primary">✓</span> {h}
          </li>
        ))}
      </ul>
    </section>
  );
}
