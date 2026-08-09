import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { getHomepageData, getHomepageBanners } from '@/lib/homepage';
import { cmsApi } from '@/lib/api';
import { ShopByCategorySection } from '@/components/homepage/shop-by-category';
import { JsonLd } from '@/components/seo/JsonLd';
import { organizationJsonLd, websiteJsonLd } from '@/lib/json-ld';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';
import { LazySection } from '@/components/performance/LazySection';
import { LazyPersonalizedHomeRails } from '@/components/cx/LazyPersonalizedHomeRails';
import { HomeSectionRenderer } from '@/components/banners/HomeSectionRenderer';
import { HomepageBannerProvider } from '@/components/banners/HomepageBannerProvider';
import { MarketplaceHeroBanner } from '@/components/home/MarketplaceHeroBanner';

const ShopByAge = dynamic(() => import('@/components/home/ShopByAge').then((m) => m.ShopByAge));
const FeaturedCollections = dynamic(() =>
  import('@/components/home/FeaturedCollections').then((m) => m.FeaturedCollections),
);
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
const TrustedBrandsJunction = dynamic(() =>
  import('@/components/home/TrustedBrandsJunction').then((m) => m.TrustedBrandsJunction),
);
const DealsOfTheDay = dynamic(() =>
  import('@/components/home/DealsOfTheDay').then((m) => m.DealsOfTheDay),
);
const AiPicksSection = dynamic(() =>
  import('@/components/home/AiPicksSection').then((m) => m.AiPicksSection),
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
  const [data, cmsHome, banners] = await Promise.all([
    getHomepageData(),
    cmsApi.getCmsHomepage().catch(() => ({ data: null })),
    getHomepageBanners(),
  ]);

  const trainEnabled = banners.trainAnimation.enabled;

  const cmsBlocks = cmsHome.data?.blocks;
  if (cmsBlocks?.length) {
    const composition = new Set([
      'shop_by_category',
      'product_rail',
      'brand_strip',
      'featured_collections',
      'testimonials',
    ]);
    const visualBlocks = cmsBlocks.filter((b) => !composition.has(b.componentKey));

    return (
      <HomepageBannerProvider trainEnabled={trainEnabled}>
        <JsonLd data={organizationJsonLd()} />
        <JsonLd data={websiteJsonLd()} />
        <CmsBlockRenderer blocks={visualBlocks} />
        <HomeSectionRenderer
          banners={banners}
          replaceHeroWithBanners={false}
          sections={[
            {
              key: 'categories',
              node: cmsBlocks.some((b) => b.componentKey === 'shop_by_category') ? (
                <ShopByCategorySection data={data.shopByCategory} />
              ) : null,
            },
            {
              key: 'featured_products',
              node: (
                <>
                  {cmsBlocks
                    .filter((b) => b.componentKey === 'product_rail')
                    .map((b) => {
                      const source = String(b.props?.source ?? 'featured');
                      if (source === 'best')
                        return <BestSellersCarousel key={b.id} products={data.bestSellers} />;
                      if (source === 'new')
                        return <NewArrivals key={b.id} products={data.newArrivals} />;
                      if (source === 'trending')
                        return <TrendingProducts key={b.id} products={data.trendingProducts} />;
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
                </>
              ),
            },
            {
              key: 'brands',
              node: cmsBlocks.some((b) => b.componentKey === 'brand_strip') ? (
                <TrustedBrandsJunction
                  data={data.trustedBrands ?? null}
                  fallbackBrands={data.brands}
                />
              ) : null,
            },
            {
              key: 'collections',
              node: cmsBlocks.some((b) => b.componentKey === 'featured_collections') ? (
                <FeaturedCollections collections={data.collections} />
              ) : null,
            },
          ]}
        />
      </HomepageBannerProvider>
    );
  }

  /*
   * ── Default marketplace homepage ──
   * Optimized for product discovery: compact hero → categories →
   * products → deals → age → brands → collections → AI → more products
   */
  return (
    <HomepageBannerProvider trainEnabled={trainEnabled}>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />

      <HomeSectionRenderer
        banners={banners}
        replaceHeroWithBanners={true}
        sections={[
          {
            key: 'hero',
            node: <MarketplaceHeroBanner />,
          },
          {
            key: 'categories',
            node: <ShopByCategorySection data={data.shopByCategory} />,
          },
          {
            key: 'trending',
            node: <TrendingProducts products={data.trendingProducts} />,
          },
          {
            key: 'deals',
            node: (
              <DealsOfTheDay
                products={[
                  ...data.featuredProducts,
                  ...data.bestSellers,
                  ...data.trendingProducts,
                ]}
              />
            ),
          },
          {
            key: 'featured_products',
            node: (
              <>
                <FeaturedProducts
                  products={data.featuredProducts}
                  bestSellers={data.bestSellers}
                  newArrivals={data.newArrivals}
                  trending={data.trendingProducts}
                />
                <LazyPersonalizedHomeRails />
              </>
            ),
          },
          {
            key: 'shop_by_age',
            node: (
              <LazySection>
                <ShopByAge />
              </LazySection>
            ),
          },
          {
            key: 'brands',
            node: (
              <LazySection>
                <TrustedBrandsJunction
                  data={data.trustedBrands ?? null}
                  fallbackBrands={data.brands}
                />
              </LazySection>
            ),
          },
          {
            key: 'collections',
            node: (
              <LazySection>
                <FeaturedCollections collections={data.collections} />
              </LazySection>
            ),
          },
          {
            key: 'ai_picks',
            node: (
              <LazySection>
                <AiPicksSection />
              </LazySection>
            ),
          },
          {
            key: 'new_arrivals',
            node: <NewArrivals products={data.newArrivals} />,
          },
          {
            key: 'best_sellers',
            node: <BestSellersCarousel products={data.bestSellers} />,
          },
        ]}
      />
    </HomepageBannerProvider>
  );
}
