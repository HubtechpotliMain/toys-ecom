import { Gift } from 'lucide-react';

interface ProductPerfectForProps {
  items: string[];
}

export function ProductPerfectFor({ items }: ProductPerfectForProps) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Perfect for</h2>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1.5 rounded-full border border-surface-ink/12 bg-white px-3 py-1.5 text-sm text-surface-ink"
          >
            <Gift className="h-3.5 w-3.5 text-spark-600" aria-hidden />
            {item}
          </span>
        ))}
      </div>
    </section>
  );
}
