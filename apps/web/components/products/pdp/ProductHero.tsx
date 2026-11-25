'use client';

import { useMemo, useState } from 'react';
import type { PDPView } from '@repo/types';
import { ProductGallery } from './ProductGallery';
import { ProductBuyBox } from './ProductBuyBox';
import { ProductStickyBar } from './ProductStickyBar';
import { useVariantSelection } from './useVariantSelection';
import { pdpMediaImages, pdpMediaVideos } from '@/lib/product-view/adapters';
import { variantPrimaryImageId } from '@/lib/product-view/variant-media';

interface ProductHeroProps {
  product: PDPView;
  sidebar?: React.ReactNode;
  /**
   * Real product facts. On large screens they sit beneath the gallery, filling
   * the media column — a square image is far shorter than the buy column, so
   * the left side used to end in several hundred pixels of dead space. On
   * small screens grid order puts them after the buy box, where they belong.
   * Rendered exactly once either way.
   */
  underGallery?: React.ReactNode;
}

export function ProductHero({ product, sidebar, underGallery }: ProductHeroProps) {
  // One owner for the selected variant. Both the gallery and the buy box read
  // from it in the same render, so the swatch and the photos can never
  // disagree — not even for a frame.
  const selection = useVariantSelection(product);
  const { selectedVariantId } = selection;
  // Lifted for the same reason: the sticky bar used to add a hard-coded
  // quantity of 1, so a parent who picked 3 in the buy box and then tapped the
  // bar's Buy Now got one. Both surfaces now read the same number.
  const [quantity, setQuantity] = useState(1);

  // THE COMPLETE PRODUCT GALLERY. Never filtered by variant.
  //
  // This used to be `resolvePdpGalleryImages(allImages, selectedVariantId)`,
  // which keeps only the selected variant's shots plus shared media — so
  // picking Black deleted every Red and White photo from the gallery and the
  // counter went from 7 images to 2. A shopper comparing colours had no way
  // back except re-selecting the swatch.
  //
  // Variant selection now moves the HERO (see `focusMediaId`) and changes
  // nothing about which images exist.
  const images = useMemo(() => pdpMediaImages(product), [product]);
  const videos = useMemo(() => pdpMediaVideos(product), [product]);

  // Which slide the gallery should jump to when the variant changes. Null when
  // the variant owns no image of its own — the hero then stays put rather than
  // snapping to something unrelated.
  const focusMediaId = useMemo(
    () => variantPrimaryImageId(images, selectedVariantId),
    [images, selectedVariantId],
  );

  return (
    <>
      {/* Explicit row placement at lg: gallery and the facts block share the
          left column (rows 1 and 2) while the buy column spans both. Below lg
          the same three children simply stack in source order. */}
      {/* Phones: the photo and the buy box are ONE full-bleed white sheet on
          the cream page, closed off by a hairline rather than a drop shadow;
          the blocks after it sit on the cream, 12px apart. From md the buy box
          is its own bordered panel; from lg the two-column layout is as before.
          The photo carries no discount badge any more — the price row right
          under it says the same thing, and the badge covered the box art. */}
      <div className="grid items-start gap-0 md:gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16">
        <div className="-mx-4 bg-white md:mx-0 md:bg-transparent lg:col-span-7 lg:col-start-1 lg:row-start-1">
          <ProductGallery
            name={product.general.name}
            images={images}
            videos={videos}
            focusMediaId={focusMediaId}
          />
        </div>
        <div className="space-y-3 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1 lg:space-y-6">
          <div className="-mx-4 border-b border-surface-ink/8 bg-white px-4 pb-5 pt-1 md:mx-0 md:rounded-2xl md:border md:p-5 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
            <ProductBuyBox
              product={product}
              selection={selection}
              quantity={quantity}
              onQuantityChange={setQuantity}
            />
          </div>
          {sidebar}
        </div>
        {underGallery ? (
          <div className="mt-3 md:mt-0 lg:col-span-7 lg:col-start-1 lg:row-start-2">{underGallery}</div>
        ) : null}
      </div>
      <ProductStickyBar product={product} selectedVariantId={selectedVariantId} quantity={quantity} />
    </>
  );
}
