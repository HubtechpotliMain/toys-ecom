import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { getHomepageData, getHomepageBanners } from '@/lib/homepage';
import { BRAND_LOGO_PATHS } from '@/lib/brand-logo';
import { cmsApi, contentApi } from '@/lib/api';
import { HeroBanner } from '@/components/home/HeroBanner';
import { ShopByCategorySection } from '@/components/homepage/shop-by-category';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';
import { LazySection } from '@/components/performance/LazySection';
import { LazyPersonalizedHomeRails } from '@/components/cx/LazyPersonalizedHomeRails';
import { HomeSectionRenderer } from '@/components/banners/HomeSectionRenderer';
import { HomepageBannerProvider } from '@/components/banners/HomepageBannerProvider';
import { MerchandisingSectionRenderer } from '@/components/merchandising/MerchandisingSectionRenderer';
import { ShopByAgeSection } from '@/components/merchandising/ShopByAgeSection';
import { HomeFeed } from '@/components/home/feed/HomeFeed';

const ChooseYourAdventure = dynamic(() =>
  import('@/components/home/ChooseYourAdventure').then((m) => m.ChooseYourAdventure),
);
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
const ShopByBudget = dynamic(() =>
  import('@/components/home/ShopByBudget').then((m) => m.ShopByBudget),
);
const ShopByOccasion = dynamic(() =>
  import('@/components/home/ShopByOccasion').then((m) => m.ShopByOccasion),
);
const TestimonialsCarousel = dynamic(() =>
  import('@/components/home/TestimonialsCarousel').then((m) => m.TestimonialsCarousel),
);
const TrustedBrandsJunction = dynamic(() =>
  import('@/components/home/TrustedBrandsJunction').then((m) => m.TrustedBrandsJunction),
);
const DealsOfTheDay = dynamic(() =>
  import('@/components/home/DealsOfTheDay').then((m) => m.DealsOfTheDay),
);

export const revalidate = 60;

export const metadata: Metadata = {
  // `title.absolute` bypasses the root layout's `%s | Khilona Junction` template —
  // a plain string here would get the template applied on top of it, rendering as
  // "Khilona Junction | Premium Toys for Every Age | Khilona Junction" (confirmed live).
  title: { absolute: 'Khilona Junction | Premium Toys for Every Age' },
  description:
    "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India. Shop by age, brand, and collection.",
  openGraph: {
    title: 'Khilona Junction | Premium Toys for Every Age',
    description: "India's premium toy destination — safe, fun, and delivered with love.",
    type: 'website',
    url: '/',
    // Next replaces a parent's `openGraph` wholesale rather than merging it,
    // so the layout's share image has to be restated (it was missing live).
    images: [{ url: BRAND_LOGO_PATHS.ogImage, width: 1200, height: 564, alt: 'Khilona Junction' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Khilona Junction',
    description: "India's premium toy destination.",
    images: [BRAND_LOGO_PATHS.ogImage],
  },
  alternates: { canonical: '/' },
};

/** One card per product: the deals rail concatenates four rails that overlap heavily. */
function uniqueProducts<T extends { id: string }>(lists: T[][]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const list of lists) {
    for (const p of list) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
    }
  }
  return out;
}

export default async function HomePage() {
  const [data, cmsHome, banners, contentSections, ageGroups] = await Promise.all([
    getHomepageData(),
    cmsApi.getCmsHomepage().catch(() => ({ data: null })),
    getHomepageBanners(),
    contentApi.getSections('homepage').catch(() => ({ data: [] })),
    contentApi.getAgeGroups().catch(() => ({ data: [] })),
  ]);

  const cmsSections = contentSections.data ?? [];
  const cmsAgeGroups = ageGroups.data ?? [];

  const hasHeroBanners = (banners.byPosition.hero?.length ?? 0) > 0;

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
      <HomepageBannerProvider trainEnabled={false}>
        {/* Organization/WebSite JSON-LD already rendered globally in app/layout.tsx via
            homepageGraphJsonLd() — repeating it here duplicated identical @ids (confirmed live). */}
        <h1 className="sr-only">Khilona Junction — Premium Toys for Every Age</h1>
        <CmsBlockRenderer blocks={visualBlocks} />
        <HomeSectionRenderer
          banners={banners}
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
            {
              key: 'testimonials',
              node: cmsBlocks.some((b) => b.componentKey === 'testimonials') ? (
                <TestimonialsCarousel reviews={data.featuredReviews} />
              ) : null,
            },
          ]}
        />
        <ShopByAgeSection ageGroups={cmsAgeGroups} />
        {cmsSections.length > 0 && <MerchandisingSectionRenderer sections={cmsSections} />}
        {/* Last on the page, behind HOME_FEED_ENABLED: renders nothing until the flag is on and the shopper is near it. */}
        <HomeFeed />
      </HomepageBannerProvider>
    );
  }

  return (
    <HomepageBannerProvider trainEnabled={false}>
      {/* Organization/WebSite JSON-LD already rendered globally in app/layout.tsx via
          homepageGraphJsonLd() — repeating it here duplicated identical @ids (confirmed live). */}
      {/* The homepage previously had zero <h1> anywhere on the page (confirmed live) —
          visually hidden since the hero banner is the real visual heading. */}
      <h1 className="sr-only">Khilona Junction — Premium Toys for Every Age</h1>

      <HomeSectionRenderer
        banners={banners}
        sections={[
          {
            key: 'hero',
            node: hasHeroBanners ? null : <HeroBanner />,
          },
          {
            key: 'categories',
            node: <ShopByCategorySection data={data.shopByCategory} />,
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
            key: 'new_arrivals',
            node: <NewArrivals products={data.newArrivals} />,
          },
          {
            key: 'shop_by_age',
            node: <ShopByAgeSection ageGroups={cmsAgeGroups} />,
          },
          {
            // Built (countdown timer, urgency styling) but never wired into the
            // page before this pass — visual rhythm needs a "deals" beat and
            // this already existed for it.
            key: 'deals',
            node: (
              <DealsOfTheDay
                products={uniqueProducts([
                  data.trendingProducts,
                  data.bestSellers,
                  data.newArrivals,
                  data.featuredProducts,
                ])}
              />
            ),
          },
          {
            key: 'shop_by_budget',
            node: (
              <LazySection>
                <ShopByBudget />
              </LazySection>
            ),
          },
          {
            key: 'shop_by_occasion',
            node: (
              <LazySection>
                <ShopByOccasion />
              </LazySection>
            ),
          },
          {
            key: 'choose_your_adventure',
            node: (
              <LazySection>
                <ChooseYourAdventure data={data.chooseYourAdventure ?? null} />
              </LazySection>
            ),
          },
          {
            key: 'best_sellers',
            node: <BestSellersCarousel products={data.bestSellers} />,
          },
          {
            key: 'trending',
            node: (
              <LazySection>
                <TrendingProducts products={data.trendingProducts} />
              </LazySection>
            ),
          },
          {
            key: 'why_khilona',
            node: (
              <LazySection>
                <WhyKhilona />
              </LazySection>
            ),
          },
          {
            key: 'testimonials',
            node: <TestimonialsCarousel reviews={data.featuredReviews} />,
          },
        ]}
      />
      {cmsSections.length > 0 && <MerchandisingSectionRenderer sections={cmsSections} />}
      <HomeFeed />
    </HomepageBannerProvider>
  );
}
