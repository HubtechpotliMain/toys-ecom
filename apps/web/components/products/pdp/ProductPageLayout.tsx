import dynamic from 'next/dynamic';
import type { ProductPagePayload } from '@repo/types';
import { ProductHero } from './ProductHero';
import { ProductTrustStrip } from './ProductTrustStrip';
import { ProductOffers } from './ProductOffers';
import { ProductShippingPincode } from './ProductShippingPincode';
import { ProductReturnPolicy } from './ProductReturnPolicy';
import { LazySection } from '@/components/performance/LazySection';

const ProductPerfectFor = dynamic(() => import('./ProductPerfectFor').then((m) => m.ProductPerfectFor));
const ProductDevelopmentBenefits = dynamic(() =>
  import('./ProductDevelopmentBenefits').then((m) => m.ProductDevelopmentBenefits),
);
const ProductSizeComparison = dynamic(() => import('./ProductSizeComparison').then((m) => m.ProductSizeComparison));
const ProductWhatsInBox = dynamic(() => import('./ProductWhatsInBox').then((m) => m.ProductWhatsInBox));
const ProductHighlights = dynamic(() => import('./ProductHighlights').then((m) => m.ProductHighlights));
const ProductWhyParentsLove = dynamic(() => import('./ProductWhyParentsLove').then((m) => m.ProductWhyParentsLove));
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
  product: ProductPagePayload;
}

export function ProductPageLayout({ product }: ProductPageLayoutProps) {
  const pdp = product.pdpContent;
  const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0];

  const sidebar = (
    <>
      <ProductTrustStrip items={product.trust} />
      <ProductOffers offers={product.offers} />
      <ProductShippingPincode weightGrams={defaultVariant?.weightGrams ?? product.totalWeightGrams} />
      <ProductReturnPolicy />
    </>
  );

  return (
    <article className="pb-20 md:pb-0">
      <ProductHero product={product} sidebar={sidebar} />

      <div className="container mx-auto mt-12 space-y-16 px-4 md:space-y-24">
        <LazySection minHeight="8rem">
          {pdp?.perfectFor && <ProductPerfectFor items={pdp.perfectFor} />}
        </LazySection>
        <LazySection minHeight="8rem">
          {pdp?.highlights && <ProductHighlights items={pdp.highlights} />}
        </LazySection>
        <LazySection minHeight="8rem">
          {pdp?.developmentBenefits && <ProductDevelopmentBenefits items={pdp.developmentBenefits} />}
        </LazySection>
        <LazySection minHeight="8rem">
          {pdp?.parentHighlights && (
            <ProductWhyParentsLove highlights={pdp.parentHighlights} reviewCount={product.reviewCount} />
          )}
        </LazySection>
        <LazySection minHeight="10rem">
          {pdp?.sizeComparison && <ProductSizeComparison data={pdp.sizeComparison} />}
        </LazySection>
        <LazySection minHeight="8rem">
          {pdp?.boxContents && <ProductWhatsInBox items={pdp.boxContents} />}
        </LazySection>
        <LazySection minHeight="12rem">
          <ProductTabs product={product} />
        </LazySection>
        <LazySection minHeight="12rem">
          <ProductReviews product={product} />
        </LazySection>
        <LazySection minHeight="10rem">
          <ProductQA productId={product.id} />
        </LazySection>
        <LazySection minHeight="10rem">
          <ProductToyAssistant productId={product.id} productName={product.name} />
        </LazySection>
        <LazySection minHeight="14rem">
          <ProductRecommendations product={product} />
        </LazySection>
      </div>
    </article>
  );
}
