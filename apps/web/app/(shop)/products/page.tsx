import { Suspense } from 'react';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { FilterSidebar } from '@/components/products/FilterSidebar';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import type { Metadata } from 'next';
import { catalogApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductGrid } from '@/components/products/ProductGrid';
import { ProductFilters } from '@/components/products/ProductFilters';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { EmptyState } from '@/components/common/EmptyState';
import type { ProductFilter } from '@repo/types';

export const metadata: Metadata = {
  title: 'All Products',
  description: 'Browse our full collection of quality toys for kids of all ages.',
};

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function ProductsList({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const filters: ProductFilter = {
    category: typeof searchParams.category === 'string' ? searchParams.category : undefined,
    brand: typeof searchParams.brand === 'string' ? searchParams.brand : undefined,
    sort: (searchParams.sort as ProductFilter['sort']) ?? 'newest',
    q: typeof searchParams.q === 'string' ? searchParams.q : undefined,
    limit: 24,
  };

  try {
    const res = await catalogApi.getProducts(filters);
    const products = res.data ?? [];

    if (products.length === 0) {
      return <EmptyState title="No products found" description="Try adjusting your filters or search terms." />;
    }

    return <ProductGrid products={products} />;
  } catch {
    return (
      <EmptyState
        title="Unable to load products"
        description="Please check your connection and try again."
      />
    );
  }
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;

  return (
    <ShopContainer>
      <div className="py-4">
        <Breadcrumbs 
          items={[
            { label: 'Home', href: '/' },
            { label: 'All Products', href: '/products' }
          ]} 
        />
      </div>
      
      <PageHeader title="All Products" description="Discover our complete toy collection" />
      
      <div className="mb-6 lg:mb-0">
        <Suspense fallback={null}>
          <ProductFilters />
        </Suspense>
      </div>
      
      <div className="flex gap-6 lg:mt-6">
        <Suspense fallback={null}>
          <FilterSidebar />
        </Suspense>
        
        <div className="flex-1">
          <Suspense fallback={<ProductGridSkeleton />}>
            <ProductsList searchParams={params} />
          </Suspense>
        </div>
      </div>
    </ShopContainer>
  );
}
