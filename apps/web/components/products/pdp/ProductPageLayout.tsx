import dynamic from 'next/dynamic';
import type { StorefrontPdpResponse } from '@repo/types';
import { ProductHero } from './ProductHero';
import { ProductTrustStrip } from './ProductTrustStrip';
import { ProductOffers } from './ProductOffers';
import { ProductShippingPincode } from './ProductShippingPincode';
import { ProductReturnPolicy } from './ProductReturnPolicy';
import { ProductComplianceBlock } from './ProductComplianceBlock';
import { ProductGiftSection } from './ProductGiftSection';
import { ProductFaqsSection } from './ProductFaqsSection';
import { ProductQuickDetails } from './ProductQuickDetails';
// Statically imported: it renders in two responsive slots, and a next/dynamic
// boundary duplicated across them made the server and client trees disagree.
import { ProductHighlights } from './ProductHighlights';
import { LazySection } from '@/components/performance/LazySection';
import { pdpContentSections, pdpDefaultVariant, pdpTrustBullets } from '@/lib/product-view/adapters';

const ProductPerfectFor = dynamic(() => import('./ProductPerfectFor').then((m) => m.ProductPerfectFor));
const ProductDevelopmentBenefits = dynamic(() =>
  import('./ProductDevelopmentBenefits').then((m) => m.ProductDevelopmentBenefits),
);
const ProductSizeComparison = dynamic(() => import('./ProductSizeComparison').then((m) => m.ProductSizeComparison));
const ProductWhatsInBox = dynamic(() => import('./ProductWhatsInBox').then((m) => m.ProductWhatsInBox));
const ProductWhyParentsLove = dynamic(() => import('./ProductWhyParentsLove').then((m) => m.ProductWhyParentsLove));
const ProductFrequentlyBoughtTogether = dynamic(() =>
  import('./ProductFrequentlyBoughtTogether').then((m) => m.ProductFrequentlyBoughtTogether),
);
const ProductTabs = dynamic(() => import('./ProductTabs').then((m) => m.ProductTabs));
const ProductRecommendations = dynamic(() => import('./ProductRecommendations').then((m) => m.ProductRecommendations));

const ProductReviews = dynamic(() => import('./ProductReviews').then((m) => m.ProductReviews), {
  loading: () => <div className="h-48 animate-pulse rounded-xl bg-muted" />,
});
const ProductQA = dynamic(() => import('./ProductQA').then((m) => m.ProductQA), {
  loading: () => <div className="h-32 animate-pulse rounded-xl bg-muted" />,
});
const ProductToyAssistant = dynamic(() => import('./ProductToyAssistant').then((m) => m.ProductToyAssistant), {
  loading: () => <div className="h-40 animate-pulse rounded-xl bg-muted" />,
});

interface ProductPageLayoutProps {
  data: StorefrontPdpResponse;
}

export function ProductPageLayout({ data }: ProductPageLayoutProps) {
  const { product, offers } = data;
  const pdp = pdpContentSections(product);
  const defaultVariant = pdpDefaultVariant(product);

  const sidebar = (
    <div className="divide-y divide-surface-ink/8 border-t border-surface-ink/8">
      <ProductTrustStrip items={pdpTrustBullets(product)} />
      <ProductOffers offers={offers} />
      <ProductShippingPincode weightGrams={defaultVariant?.weightGrams ?? null} />
      <ProductReturnPolicy returnPolicy={product.compliance?.returnPolicy} />
    </div>
  );

  // Real, data-backed facts that fill the desktop media column beneath the
  // gallery. Both pieces already render nothing when the product carries no
  // such data, so a sparse product simply shows less — never filler.
  const underGallery = (
    <div className="space-y-8">
      <ProductQuickDetails product={product} />
      {pdp?.highlights ? <ProductHighlights items={pdp.highlights} /> : null}
    </div>
  );

  // Clear the fixed mobile bars: bottom nav (visible <lg) + sticky purchase bar
  // (visible <md, stacked above the nav). Padding drops to 0 at lg where no
  // fixed bars remain.
  return (
    <article className="pb-[calc(8rem+env(safe-area-inset-bottom))] lg:pb-0">
      <ProductHero product={product} sidebar={sidebar} underGallery={underGallery} />

      <div className="container mx-auto mt-12 space-y-16 px-4 md:space-y-24">
        {/* Quick details and highlights now render once, inside the hero grid
            (see `underGallery`) — under the gallery at lg, after the buy box
            below it. */}
        <LazySection minHeight="8rem">
          {pdp?.perfectFor && <ProductPerfectFor items={pdp.perfectFor} />}
        </LazySection>
        <LazySection minHeight="8rem">
          {pdp?.developmentBenefits && <ProductDevelopmentBenefits items={pdp.developmentBenefits} />}
        </LazySection>
        <LazySection minHeight="8rem">
          {pdp?.parentHighlights && (
            <ProductWhyParentsLove
              highlights={pdp.parentHighlights}
          reviewCount={product.reviews?.summary?.reviewCount ?? 0}
            />
          )}
        </LazySection>
        <LazySection minHeight="10rem">
          {pdp?.sizeComparison && <ProductSizeComparison data={pdp.sizeComparison} />}
        </LazySection>
        <LazySection minHeight="10rem">
          <ProductFrequentlyBoughtTogether product={product} />
        </LazySection>
        <LazySection minHeight="8rem">
          {pdp?.boxContents && <ProductWhatsInBox items={pdp.boxContents} />}
        </LazySection>
        <LazySection minHeight="12rem">
          <ProductTabs product={product} />
        </LazySection>
        {pdp.faqs?.length ? (
          <LazySection minHeight="8rem">
            <ProductFaqsSection faqs={pdp.faqs} />
          </LazySection>
        ) : null}
        <LazySection minHeight="8rem">
          <ProductComplianceBlock compliance={product.compliance} />
        </LazySection>
        <LazySection minHeight="6rem">
          <ProductGiftSection gifting={product.gifting} />
        </LazySection>
        <LazySection minHeight="12rem">
          <ProductReviews product={product} />
        </LazySection>
        <LazySection minHeight="10rem">
          <ProductQA productId={product.id} />
        </LazySection>
        <LazySection minHeight="10rem">
          <ProductToyAssistant
            productId={product.id}
            productName={product.general.name}
            categoryName={product.general.category?.name}
            productTypeCode={product.general.productTypeCode}
            ageMin={product.general.ageMin}
            ageMax={product.general.ageMax}
          />
        </LazySection>
        <LazySection minHeight="14rem">
          <ProductRecommendations product={product} />
        </LazySection>
      </div>
    </article>
  );
}
