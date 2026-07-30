import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { getHomepageData, getDiscoveryNav } from '@/lib/homepage';
import { cmsApi } from '@/lib/api';
import { Hero } from '@/components/hero/Hero';
import { ShopByCategorySection } from '@/components/homepage/shop-by-category';
import { JsonLd } from '@/components/seo/JsonLd';
import { organizationJsonLd, websiteJsonLd } from '@/lib/json-ld';
import { HERO_BACKGROUND_PATHS } from '@/components/hero/HeroLayers/hero-background.constants';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';
import { LazySection } from '@/components/performance/LazySection';
import { LazyPersonalizedHomeRails } from '@/components/cx/LazyPersonalizedHomeRails';

const ChooseJourneySection = dynamic(() =>
  import('@/components/homepage/choose-journey').then((m) => m.ChooseJourneySection),
);
const ShopByPassion = dynamic(() =>
  import('@/components/home/ShopByPassion').then((m) => m.ShopByPassion),
);
const ShopByAge = dynamic(() => import('@/components/home/ShopByAge').then((m) => m.ShopByAge));
const BrandStrip = dynamic(() => import('@/components/home/BrandStrip').then((m) => m.BrandStrip));
const FeaturedCollections = dynamic(() =>
  import('@/components/home/FeaturedCollections').then((m) => m.FeaturedCollections),
);
const WhyKhilona = dynamic(() => import('@/components/home/WhyKhilona').then((m) => m.WhyKhilona));
const FeaturedProducts = dynamic(() =>
  import('@/components/home/ProductRails').then((m) => m.FeaturedProducts),
);
const BestSellersCarousel = dynamic(() =>
  import('@/components/home/ProductRails').then((m) => m.BestSellersCarousel),
);
const NewArrivals = dynamic(() => import('@/components/home/ProductRails').then((m) => m.NewArrivals));
const TrendingProducts = dynamic(() =>
  import('@/components/home/ProductRails').then((m) => m.TrendingProducts),
);
const TestimonialsCarousel = dynamic(() =>
  import('@/components/home/TestimonialsCarousel').then((m) => m.TestimonialsCarousel),
);
const NewsletterSection = dynamic(() =>
  import('@/components/home/NewsletterSection').then((m) => m.NewsletterSection),
);

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Khilona Junction | Premium Toys for Every Age',
  description:
    "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India. Shop by age, brand, and collection.",
  openGraph: {
    title: 'Khilona Junction | Premium Toys for Every Age',
    description: "India's premium toy destination — safe, fun, and delivered with love.",
    type: 'website',
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Khilona Junction',
    description: "India's premium toy destination.",
  },
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const [data, discovery, cmsHome] = await Promise.all([
    getHomepageData(),
    getDiscoveryNav(),
    cmsApi.getCmsHomepage().catch(() => ({ data: null })),
  ]);

  const cmsBlocks = cmsHome.data?.blocks;
  if (cmsBlocks?.length) {
    const composition = new Set([
      'shop_by_category',
      'product_rail',
      'brand_strip',
      'featured_collections',
      'testimonials',
      'newsletter',
    ]);
    const visualBlocks = cmsBlocks.filter((b) => !composition.has(b.componentKey));

    return (
      <>
        <JsonLd data={organizationJsonLd()} />
        <JsonLd data={websiteJsonLd()} />
        <CmsBlockRenderer blocks={visualBlocks} />
        {cmsBlocks.some((b) => b.componentKey === 'shop_by_category') && (
          <ShopByCategorySection data={data.shopByCategory} />
        )}
        {cmsBlocks
          .filter((b) => b.componentKey === 'product_rail')
          .map((b) => {
            const source = String(b.props?.source ?? 'featured');
            if (source === 'best') return <BestSellersCarousel key={b.id} products={data.bestSellers} />;
            if (source === 'new') return <NewArrivals key={b.id} products={data.newArrivals} />;
            if (source === 'trending') return <TrendingProducts key={b.id} products={data.trendingProducts} />;
            return (
              <FeaturedProducts
                key={b.id}
                products={data.featuredProducts}
                bestSellers={data.bestSellers}
                newArrivals={data.newArrivals}
                trending={data.trendingProducts}
              />
            );
          })}
        {cmsBlocks.some((b) => b.componentKey === 'brand_strip') && (
          <BrandStrip brands={data.brands} />
        )}
        {cmsBlocks.some((b) => b.componentKey === 'featured_collections') && (
          <FeaturedCollections collections={data.collections} />
        )}
        {cmsBlocks.some((b) => b.componentKey === 'testimonials') && (
          <TestimonialsCarousel reviews={data.featuredReviews} />
        )}
        {cmsBlocks.some((b) => b.componentKey === 'newsletter') && <NewsletterSection />}
      </>
    );
  }

  return (
    <>
      <link
        rel="preload"
        as="image"
        href={HERO_BACKGROUND_PATHS.desktop.before.webp}
        type="image/webp"
      />
      <link
        rel="preload"
        as="image"
        href={HERO_BACKGROUND_PATHS.desktop.after.webp}
        type="image/webp"
      />
      <link
        rel="preload"
        as="image"
        href={HERO_BACKGROUND_PATHS.mobile.before.webp}
        type="image/webp"
      />
      <link
        rel="preload"
        as="image"
        href={HERO_BACKGROUND_PATHS.mobile.after.webp}
        type="image/webp"
      />
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />

      {/* Browse flow: Hero → Journey → Categories → Products → Brands → New → Age → Best → Trust */}
      <Hero />
      <LazySection minHeight="20rem">
        <ChooseJourneySection />
      </LazySection>
      <ShopByCategorySection data={data.shopByCategory} />
      <FeaturedProducts
        products={data.featuredProducts}
        bestSellers={data.bestSellers}
        newArrivals={data.newArrivals}
        trending={data.trendingProducts}
      />
      <LazyPersonalizedHomeRails />
      <LazySection>
        <BrandStrip brands={data.brands} />
      </LazySection>
      <LazySection>
        <FeaturedCollections collections={data.collections} />
      </LazySection>
      <NewArrivals products={data.newArrivals} />
      <LazySection>
        <ShopByAge />
      </LazySection>
      <LazySection>
        <ShopByPassion interests={discovery?.interest ?? []} />
      </LazySection>
      <BestSellersCarousel products={data.bestSellers} />
      <LazySection>
        <TrendingProducts products={data.trendingProducts} />
      </LazySection>
      <LazySection>
        <WhyKhilona />
      </LazySection>
      <TestimonialsCarousel reviews={data.featuredReviews} />
      <NewsletterSection />
    </>
  );
}
