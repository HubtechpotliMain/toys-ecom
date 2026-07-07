import type { PdpContent } from '@repo/types';

interface ProductDevelopmentBenefitsProps {
  items: NonNullable<PdpContent['developmentBenefits']>;
}

export function ProductDevelopmentBenefits({ items }: ProductDevelopmentBenefitsProps) {
  if (!items?.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Development benefits</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.title} className="rounded-xl border bg-card p-4">
            <p className="font-medium">{item.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
