import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { getHomepageData, getDiscoveryNav } from '@/lib/homepage';
import { Hero } from '@/components/hero/Hero';
import { ChooseJourneySection } from '@/components/homepage/choose-journey';
import { ShopByCategorySection } from '@/components/homepage/shop-by-category';
import { ShopByPassion } from '@/components/home/ShopByPassion';
import { ShopByAge } from '@/components/home/ShopByAge';
import { BrandStrip } from '@/components/home/BrandStrip';
import { FeaturedCollections } from '@/components/home/FeaturedCollections';
import { WhyKhilona } from '@/components/home/WhyKhilona';
import { JsonLd } from '@/components/seo/JsonLd';
import { organizationJsonLd, websiteJsonLd } from '@/lib/json-ld';
import { HERO_BACKGROUND_PATHS } from '@/components/hero/HeroLayers/hero-background.constants';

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
  const [data, discovery] = await Promise.all([getHomepageData(), getDiscoveryNav()]);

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

      <Hero />
      <ChooseJourneySection />
      <ShopByCategorySection data={data.shopByCategory} />
      <FeaturedProducts products={data.featuredProducts} />
      <ShopByPassion interests={discovery?.interest ?? []} />
      <ShopByAge />
      <BrandStrip brands={data.brands} />
      <FeaturedCollections collections={data.collections} />
      <BestSellersCarousel products={data.bestSellers} />
      <NewArrivals products={data.newArrivals} />
      <TrendingProducts products={data.trendingProducts} />
      <WhyKhilona />
      <TestimonialsCarousel reviews={data.featuredReviews} />
      <NewsletterSection />
    </>
  );
}
