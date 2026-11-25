import Image from 'next/image';
import type { PdpContent } from '@repo/types';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface ProductSizeComparisonProps {
  data: PdpContent['sizeComparison'];
}

export function ProductSizeComparison({ data }: ProductSizeComparisonProps) {
  if (!data) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Size comparison</h2>
      <p className="font-medium text-surface-ink">{data.label}</p>
      <p className="text-sm text-surface-ink-muted">{data.description}</p>
      {data.imageUrl && (
        <div className="relative mt-2 aspect-[2/1] overflow-hidden bg-surface-mist">
          <Image src={data.imageUrl} alt={data.label} fill className="object-contain" sizes="(max-width: 768px) 100vw, 50vw" unoptimized={!isOptimizableImageHost(data.imageUrl)} />
        </div>
      )}
    </section>
  );
}
