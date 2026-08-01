'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { cxApi } from '@/lib/api';
import { ProductCard } from '@/components/products/ProductCard';
import type { SearchView } from '@repo/types';
import { toProductCardProduct } from '@/lib/product-view/adapters';

export default function SmartCollectionsPage() {
  const { data: collections } = useQuery({
    queryKey: ['cx', 'smart-collections'],
    queryFn: async () => {
      const res = await cxApi.smartCollections();
      return (res.data ?? []) as Array<{ slug: string; name: string; description: string | null }>;
    },
  });

  const firstSlug = collections?.[0]?.slug;
  const { data: featured } = useQuery({
    queryKey: ['cx', 'smart-collection', firstSlug],
    enabled: Boolean(firstSlug),
    queryFn: async () => {
      const res = await cxApi.smartCollection(firstSlug!);
      return res.data?.products ?? [];
    },
  });

  return (
    <ShopContainer>
      <div className="py-10">
        <SectionHeader title="Smart Collections" subtitle="Configurable curated sets powered by CX" />
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(collections ?? []).map((c) => (
            <Link
              key={c.slug}
              href={`/explore/smart-collections/${c.slug}`}
              className="rounded-friendly border border-border p-4 hover:border-joy-500 transition-colors"
            >
              <p className="font-medium">{c.name}</p>
              {c.description && <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>}
            </Link>
          ))}
        </div>
        {featured && featured.length > 0 && (
          <div className="mt-10">
            <h2 className="text-lg font-semibold mb-4">Preview: {collections?.[0]?.name}</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {featured.slice(0, 8).map((p: SearchView) => (
                <ProductCard key={p.id} product={toProductCardProduct(p)} />
              ))}
            </div>
          </div>
        )}
      </div>
    </ShopContainer>
  );
}
