import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { catalogApi } from '@/lib/api';
import { HeroBanner } from '@/components/home/HeroBanner';
import { CategoryGrid } from '@/components/home/CategoryGrid';
import { ProductGrid } from '@/components/products/ProductGrid';
import { JsonLd } from '@/components/seo/JsonLd';
import { organizationJsonLd } from '@/lib/json-ld';

export default async function HomePage() {
  let homepage = null;
  try {
    const res = await catalogApi.getHomepage();
    homepage = res.data;
  } catch {
    homepage = null;
  }

  return (
    <>
      <JsonLd data={organizationJsonLd()} />

      <div className="space-y-12">
        <HeroBanner banners={homepage?.banners ?? []} />

        {homepage?.categories && homepage.categories.length > 0 && (
          <section>
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-2xl font-bold">Shop by Category</h2>
              <Button asChild variant="ghost">
                <Link href="/categories">
                  View all <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
            <CategoryGrid categories={homepage.categories} />
          </section>
        )}

        {homepage?.featuredProducts && homepage.featuredProducts.length > 0 && (
          <section>
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-2xl font-bold">Featured Toys</h2>
              <Button asChild variant="ghost">
                <Link href="/products?sort=popular">
                  View all <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
            <ProductGrid products={homepage.featuredProducts} />
          </section>
        )}

        {homepage?.collections && homepage.collections.length > 0 && (
          <section>
            <h2 className="mb-6 text-2xl font-bold">Collections</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {homepage.collections.map((collection) => (
                <Link
                  key={collection.id}
                  href={`/collections/${collection.slug}`}
                  className="rounded-lg border p-6 transition-shadow hover:shadow-md"
                >
                  <h3 className="font-semibold">{collection.name}</h3>
                  {collection.description && (
                    <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
                      {collection.description}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
