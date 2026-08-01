'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { cxApi } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { clientAuth } from '@/lib/auth-client';
import { ProductCard } from '@/components/products/ProductCard';
import type { SearchView } from '@repo/types';
import { toProductCardProduct } from '@/lib/product-view/adapters';

export default function SmartCollectionDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { token } = useAuth();
  const guestId = clientAuth.getGuestId();

  const { data, isLoading } = useQuery({
    queryKey: ['cx', 'smart-collection', slug],
    queryFn: async () => {
      const res = await cxApi.smartCollection(slug, token, guestId);
      return res.data as { collection?: { name: string; description: string | null }; products: SearchView[] };
    },
  });

  return (
    <ShopContainer>
      <div className="py-10">
        <SectionHeader
          title={data?.collection?.name ?? slug}
          subtitle={data?.collection?.description ?? 'Personalized smart collection'}
        />
        {isLoading && <div className="mt-8 h-40 animate-pulse rounded bg-muted" />}
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {(data?.products ?? []).map((p) => (
            <ProductCard key={p.id} product={toProductCardProduct(p)} />
          ))}
        </div>
      </div>
    </ShopContainer>
  );
}
