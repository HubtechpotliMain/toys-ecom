import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { ProductGrid } from '@/components/products/ProductGrid';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { catalogApi } from '@/lib/api';
import { brandJsonLd } from '@/lib/json-ld';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await catalogApi.getBrand(slug);
    const brand = res.data;
    if (!brand) return { title: 'Brand' };
    return {
      title: `${brand.name} | Khilona Junction`,
      description: brand.description ?? `Shop ${brand.name} toys at Khilona Junction`,
    };
  } catch {
    return { title: 'Brand' };
  }
}

export default async function BrandDetailPage({ params }: PageProps) {
  const { slug } = await params;
  let brand;
  try {
    const res = await catalogApi.getBrand(slug);
    brand = res.data;
  } catch {
    notFound();
  }
  if (!brand) notFound();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(brandJsonLd(brand)) }}
      />
      <ShopContainer>
        <div className="flex flex-col items-center gap-6 py-10 text-center md:flex-row md:text-left">
          {brand.logoUrl && (
            <div className="relative h-24 w-24 overflow-hidden rounded-friendly bg-surface-mist">
              <Image src={brand.logoUrl} alt={brand.name} fill className="object-contain p-2" />
            </div>
          )}
          <div>
            <h1 className="text-display-sm font-bold">{brand.name}</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              {brand.description ?? `Discover premium ${brand.name} toys curated for Indian families.`}
            </p>
          </div>
        </div>
        <SectionHeader title={`${brand.name} products`} />
        {brand.products.length > 0 ? (
          <ProductGrid products={brand.products} />
        ) : (
          <p className="text-muted-foreground">No products available for this brand yet.</p>
        )}
      </ShopContainer>
    </>
  );
}
