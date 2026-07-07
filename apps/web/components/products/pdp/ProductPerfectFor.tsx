import { Gift } from 'lucide-react';

interface ProductPerfectForProps {
  items: string[];
}

export function ProductPerfectFor({ items }: ProductPerfectForProps) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Perfect for</h2>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span key={item} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm">
            <Gift className="h-3.5 w-3.5 text-primary" aria-hidden />
            {item}
          </span>
        ))}
      </div>
    </section>
  );
}
