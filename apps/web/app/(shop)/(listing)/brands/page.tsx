import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo-engine';
import Link from 'next/link';
import Image from 'next/image';
import { catalogApi } from '@/lib/api';
import type { Brand } from '@/lib/api-types';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { isOptimizableImageHost } from '@/lib/image-utils';

export const metadata: Metadata = buildMetadata(
  { pageType: 'page', title: 'Toy Brands – Shop Kids Toys by Brand', description: 'Shop genuine toys from the brands stocked at Khilona Junction, with quality checks and fast delivery across India.', canonicalPath: '/brands' },
  { title: 'Toy Brands – Shop Kids Toys by Brand', description: 'Shop genuine toys from the brands stocked at Khilona Junction, with quality checks and fast delivery across India.' },
);

export default async function BrandsPage() {
  let brands: Brand[] = [];
  try {
    const res = await catalogApi.getBrands();
    brands = res.data ?? [];
  } catch {
    brands = [];
  }

  return (
    <ShopContainer>
      <PageHeader title="Brands" description="Discover toys from top brands" />
      {brands.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((brand) => (
            <Link
              key={brand.id}
              href={`/brands/${brand.slug}`}
              className="flex items-center gap-4 rounded-lg border p-4 transition-shadow hover:shadow-md"
            >
              {brand.logoUrl ? (
                <div className="relative h-12 w-12 shrink-0">
                  <Image src={brand.logoUrl} alt={brand.name} fill className="object-contain" sizes="48px" unoptimized={!isOptimizableImageHost(brand.logoUrl)} />
                </div>
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-lg font-bold">
                  {brand.name.charAt(0)}
                </div>
              )}
              <div>
                <h3 className="font-semibold">{brand.name}</h3>
                {brand.description && (
                  <p className="text-sm text-muted-foreground line-clamp-1">{brand.description}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="No brands available" />
      )}
    </ShopContainer>
  );
}
