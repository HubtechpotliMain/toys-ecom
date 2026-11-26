import dynamic from 'next/dynamic';
import type { StorefrontPdpResponse } from '@repo/types';
import { ProductHero } from './ProductHero';
import { ProductTrustStrip } from './ProductTrustStrip';
import { ProductOffers } from './ProductOffers';
import { ProductShippingPincode } from './ProductShippingPincode';
import { ProductReturnPolicy } from './ProductReturnPolicy';
import { ProductGiftSection } from './ProductGiftSection';
import { ProductFaqsSection } from './ProductFaqsSection';
import { ProductTabs } from './ProductTabs';
import { ProductQuickDetails } from './ProductQuickDetails';
// Statically imported: it renders in two responsive slots, and a next/dynamic
// boundary duplicated across them made the server and client trees disagree.
import { ProductHighlights } from './ProductHighlights';
import { ProductRelatedLinks } from './ProductRelatedLinks';
import { LazySection } from '@/components/performance/LazySection';
import { pdpContentSections, pdpDefaultVariant, pdpTrustBullets } from '@/lib/product-view/adapters';
import { cn } from '@/lib/utils';
import { PDP_BAND } from './utils';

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

  // Delivery and services: ONE block, hairline-divided inside — a full-bleed
  // white band on phones, a bordered panel beside the buy box on tablets, the
  // original divided column from lg. Delivery comes first: "when will it
  // arrive?" is the question an Indian parent asks right after the price, and
  // the answer used to sit below the trust badges and the coupons.
  const sidebar = (
    <div className="-mx-4 divide-y divide-surface-ink/8 border-y border-surface-ink/8 bg-white px-4 md:mx-0 md:rounded-2xl md:border md:px-5 lg:rounded-none lg:border-x-0 lg:border-b-0 lg:bg-transparent lg:px-0">
      <ProductShippingPincode weightGrams={defaultVariant?.weightGrams ?? null} />
      <ProductOffers offers={offers} />
      <ProductTrustStrip items={pdpTrustBullets(product)} />
      <ProductReturnPolicy returnPolicy={product.compliance?.returnPolicy} />
    </div>
  );

  // Real, data-backed facts that fill the desktop media column beneath the
  // gallery. Both pieces already render nothing when the product carries no
  // such data, so a sparse product simply shows less — never filler.
  const hasHighlights = Boolean(pdp?.highlights?.length);
  const underGallery = (
    // empty:hidden — a product with too few facts and no highlights renders
    // neither child, and an empty white band would read as a broken block.
    <div className={cn(PDP_BAND, 'space-y-6 empty:hidden lg:space-y-8')}>
      <ProductQuickDetails product={product} />
      {hasHighlights ? <ProductHighlights items={pdp.highlights!} /> : null}
    </div>
  );

  // Every entry is `[hasData, node]`. The data check happens HERE rather than
  // inside the LazySection, because LazySection reserves `minHeight` and paints
  // a pulsing skeleton into it — so a section whose product carries no data
  // used to occupy 8–14rem of empty page and then collapse on scroll. That is
  // where the page's mysterious gaps came from, not from the spacing scale.
  // Editorial content — "why parents love it", learning benefits, who it's
  // for, size, what's in the box — is the crawlable substance of a product
  // page and must be in the server-rendered HTML. LazySection is a client
  // component that renders a skeleton until the block scrolls into view, so
  // anything inside it never reaches the initial HTML. These blocks are
  // therefore rendered eagerly (they are small: lists of short strings). Only
  // the genuinely heavy, interactive, per-visitor widgets below stay lazy.
  const editorial: Array<[boolean, React.ReactNode]> = [
    [
      Boolean(pdp?.parentHighlights?.length),
      <ProductWhyParentsLove key="parents" highlights={pdp!.parentHighlights!} />,
    ],
    [
      Boolean(pdp?.developmentBenefits?.length),
      <ProductDevelopmentBenefits key="dev" items={pdp!.developmentBenefits!} />,
    ],
    [Boolean(pdp?.perfectFor?.length), <ProductPerfectFor key="perfect" items={pdp!.perfectFor!} />],
    [Boolean(pdp?.sizeComparison), <ProductSizeComparison key="size" data={pdp!.sizeComparison} />],
    [Boolean(pdp?.boxContents?.length), <ProductWhatsInBox key="box" items={pdp!.boxContents!} />],
  ];

  const sections: Array<[boolean, string, React.ReactNode]> = [
    [true, '6rem', <ProductGiftSection key="gift" gifting={product.gifting} />],
    [true, '10rem', <ProductFrequentlyBoughtTogether key="fbt" product={product} />],
    [true, '12rem', <ProductReviews key="reviews" product={product} />],
    [true, '10rem', <ProductQA key="qa" productId={product.id} />],
    [
      true,
      // Below lg the guide is one inline row (≈4.5rem), not a 10rem block.
      '4.5rem',
      <ProductToyAssistant
        key="assistant"
        productId={product.id}
        productName={product.general.name}
        categoryName={product.general.category?.name}
        productTypeCode={product.general.productTypeCode}
        ageMin={product.general.ageMin}
        ageMax={product.general.ageMax}
      />,
    ],
    [true, '14rem', <ProductRecommendations key="recs" product={product} />],
  ];

  // No bottom padding here on purpose. The fixed mobile bars are cleared at
  // document level by BottomChromeSpacer, which sits after the footer — padding
  // on this article only ever protected the article, leaving the footer's last
  // rows stranded behind the purchase bar, while adding a dead 68px gap between
  // the recommendations and the footer.
  return (
    <article>
      <ProductHero product={product} sidebar={sidebar} underGallery={underGallery} />

      {/* No nested `container` here. This block used to re-apply `container
          mx-auto px-4` inside ShopContainer's container, so every section below
          the fold sat 16px narrower on each side than the hero above it — a
          misalignment visible on any wide screen. */}
      <div className="mt-3 space-y-8 md:mt-16 md:space-y-16">
        {/* Product details and the FAQ render eagerly, outside LazySection.
            LazySection paints a skeleton until it intersects, which means its
            children never reach the server-rendered HTML — and these two carry
            the description, features, specifications, safety notes and the Q&A
            pairs behind the FAQ rich result. Deferring the single most
            crawlable block on a product page to save a few kilobytes of JS is
            a bad trade. Everything below them is genuinely below the fold and
            stays lazy. */}
        <ProductTabs product={product} />
        {pdp.faqs?.length ? <ProductFaqsSection faqs={pdp.faqs} /> : null}

        {editorial.map(([show, node]) => (show ? node : null))}

        {/* Crawlable links to related products and listings. The carousels
            below load in the browser on scroll, so they add no links to the
            server HTML. */}
        <ProductRelatedLinks product={product} />

        {sections.map(([show, minHeight, node], i) =>
          show ? (
            <LazySection key={i} minHeight={minHeight}>
              {node}
            </LazySection>
          ) : null,
        )}
      </div>
    </article>
  );
}
