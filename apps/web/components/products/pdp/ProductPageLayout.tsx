import dynamic from 'next/dynamic';
import type { ProductPagePayload } from '@repo/types';
import { ProductHero } from './ProductHero';
import { ProductTrustStrip } from './ProductTrustStrip';
import { ProductOffers } from './ProductOffers';
import { ProductShippingPincode } from './ProductShippingPincode';
import { ProductReturnPolicy } from './ProductReturnPolicy';
import { ProductPerfectFor } from './ProductPerfectFor';
import { ProductDevelopmentBenefits } from './ProductDevelopmentBenefits';
import { ProductSizeComparison } from './ProductSizeComparison';
import { ProductWhatsInBox } from './ProductWhatsInBox';
import { ProductHighlights } from './ProductHighlights';
import { ProductWhyParentsLove } from './ProductWhyParentsLove';
import { ProductTabs } from './ProductTabs';
import { ProductRecommendations } from './ProductRecommendations';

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
        {pdp?.perfectFor && <ProductPerfectFor items={pdp.perfectFor} />}
        {pdp?.highlights && <ProductHighlights items={pdp.highlights} />}
        {pdp?.developmentBenefits && <ProductDevelopmentBenefits items={pdp.developmentBenefits} />}
        {pdp?.parentHighlights && (
          <ProductWhyParentsLove highlights={pdp.parentHighlights} reviewCount={product.reviewCount} />
        )}
        {pdp?.sizeComparison && <ProductSizeComparison data={pdp.sizeComparison} />}
        {pdp?.boxContents && <ProductWhatsInBox items={pdp.boxContents} />}
        <ProductTabs product={product} />
        <ProductReviews product={product} />
        <ProductQA productId={product.id} />
        <ProductToyAssistant productId={product.id} productName={product.name} />
        <ProductRecommendations product={product} />
      </div>
    </article>
  );
}
