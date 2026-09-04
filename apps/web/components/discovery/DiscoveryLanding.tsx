import Link from 'next/link';
import Image from 'next/image';
import { Suspense } from 'react';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { JsonLd } from '@/components/seo/JsonLd';
import { DiscoveryProductSection } from '@/components/discovery/DiscoveryProductSection';
import { ProductCarousel } from '@/components/products/ProductCarousel';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { catalogApi } from '@/lib/api';
import type { DiscoveryLandingPayload } from '@/lib/api-types';
import { discoveryJsonLd } from '@/lib/json-ld';
import { isOptimizableImageHost } from '@/lib/image-utils';

const SAFETY_TIPS: Record<string, string> = {
  age: 'Always check age labels, avoid small parts for children under 3, and supervise play with batteries or magnets.',
  interest: 'Choose toys certified for your region (BIS/CE) and match complexity to your child’s developmental stage.',
  occasion: 'For gifts, include gift receipts and check return policies. Verify packaging is intact before wrapping.',
  budget: 'Great toys exist at every price — prioritize safety certifications and reputable brands over gimmicks.',
  trending: 'Trending picks are popular for a reason — still verify age suitability before you buy.',
};

interface DiscoveryLandingProps {
  data: DiscoveryLandingPayload;
}

export async function DiscoveryLanding({ data }: DiscoveryLandingProps) {
  const { dimension, products, relatedDimensions, trendingProducts } = data;
  const emoji = (dimension.metadata?.emoji as string) ?? '✨';
  const safetyTip =
    (dimension.metadata?.safetyTips as string) ?? SAFETY_TIPS[dimension.type] ?? SAFETY_TIPS.interest;

  let brands: Awaited<ReturnType<typeof catalogApi.getBrands>>['data'] = [];
  try {
    brands = (await catalogApi.getBrands()).data ?? [];
  } catch {
    brands = [];
  }

  return (
    <>
      <JsonLd data={discoveryJsonLd(dimension, products, data.meta.total)} />

      <section className="relative overflow-hidden bg-gradient-to-br from-joy-50 via-surface-snow to-trust-50 py-12 md:py-16">
        <div className="container mx-auto px-4">
          <Breadcrumbs
            items={[
              { label: 'Explore', href: '/explore' },
              { label: dimension.name },
            ]}
            withJsonLd
            currentPath={dimension.canonicalPath ?? `/explore/${dimension.type}/${dimension.slug}`}
          />
          <div className="grid gap-8 md:grid-cols-2 md:items-center">
            <div>
              <p className="mb-2 text-3xl">{emoji}</p>
              <h1 className="text-display-sm font-bold text-foreground md:text-display-md">
                {dimension.heroTitle ?? dimension.name}
              </h1>
              {dimension.heroSubtitle && (
                <p className="mt-3 max-w-lg text-lg text-muted-foreground">{dimension.heroSubtitle}</p>
              )}
              {dimension.description && (
                <p className="mt-4 text-muted-foreground">{dimension.description}</p>
              )}
            </div>
            {dimension.heroImageUrl && (
              <div className="relative aspect-[4/3] overflow-hidden rounded-friendly shadow-card">
                <Image
                  src={dimension.heroImageUrl}
                  alt={`${dimension.heroTitle ?? dimension.name} — toys at Khilona Junction`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  priority
                  unoptimized={!isOptimizableImageHost(dimension.heroImageUrl)}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {dimension.buyingGuide && (
        <section className="border-b bg-surface-mist/30 py-10">
          <div className="container mx-auto max-w-3xl px-4">
            <SectionHeader title="Buying guide" />
            <p className="mt-4 leading-relaxed text-muted-foreground">{dimension.buyingGuide}</p>
          </div>
        </section>
      )}

      <section className="border-b bg-trust-50/40 py-8">
        <div className="container mx-auto max-w-3xl px-4">
          <SectionHeader title="Safety & quality" />
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{safetyTip}</p>
        </div>
      </section>

      <section className="py-10">
        <div className="container mx-auto px-4">
          <SectionHeader title={`${dimension.name} — ${data.meta.total} products`} />
          <Suspense fallback={<ProductGridSkeleton count={8} />}>
            <DiscoveryProductSection
              type={dimension.type}
              slug={dimension.slug}
              initialProducts={products}
              total={data.meta.total}
              brands={brands}
            />
          </Suspense>
        </div>
      </section>

      {trendingProducts && trendingProducts.length > 0 && (
        <section className="border-t bg-surface-mist/20 py-10">
          <div className="container mx-auto px-4">
            <SectionHeader title="Trending now" />
            <ProductCarousel products={trendingProducts} />
          </div>
        </section>
      )}

      {relatedDimensions && relatedDimensions.length > 0 && (
        <section className="border-t py-10">
          <div className="container mx-auto px-4">
            <SectionHeader title={`More to explore`} />
            <div className="flex flex-wrap gap-2">
              {relatedDimensions.map((d) => (
                <Link
                  key={d.id}
                  href={`/explore/${d.type}/${d.slug}`}
                  className="rounded-full border bg-surface-snow px-4 py-2 text-sm hover:bg-surface-mist"
                >
                  {d.emoji} {d.name}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {dimension.faq?.length > 0 && (
        <section className="border-t bg-surface-mist/20 py-10">
          <div className="container mx-auto max-w-2xl px-4">
            <SectionHeader title="Frequently asked questions" />
            <div className="mt-4 space-y-3">
              {dimension.faq.map((item) => (
                <details key={item.question} className="rounded-friendly border bg-surface-snow px-4 py-2">
                  <summary className="cursor-pointer font-medium">{item.question}</summary>
                  <p className="mt-2 text-sm text-muted-foreground">{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
