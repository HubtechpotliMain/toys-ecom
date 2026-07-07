import Image from 'next/image';
import type { PdpContent } from '@repo/types';

interface ProductSizeComparisonProps {
  data: PdpContent['sizeComparison'];
}

export function ProductSizeComparison({ data }: ProductSizeComparisonProps) {
  if (!data) return null;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-lg font-semibold">Size comparison</h2>
      <p className="font-medium">{data.label}</p>
      <p className="text-sm text-muted-foreground">{data.description}</p>
      {data.imageUrl && (
        <div className="relative mt-2 aspect-[2/1] overflow-hidden rounded-lg bg-muted">
          <Image src={data.imageUrl} alt={data.label} fill className="object-contain" sizes="(max-width: 768px) 100vw, 50vw" />
        </div>
      )}
    </section>
  );
}
