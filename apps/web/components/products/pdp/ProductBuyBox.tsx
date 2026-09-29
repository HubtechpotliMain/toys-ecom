'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Heart, Minus, Plus, Share2, ShoppingCart, Bell, Scale } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { RatingStars } from '@repo/ui/rating-stars';
import { cartBump, wishlistHeart } from '@repo/ui/motion';
import type { PDPView } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompare } from '@/hooks/use-compare';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getDisplayPrice, variantInStock } from './utils';
import { ProductPricing } from './ProductPricing';
import { pdpMediaImages } from '@/lib/product-view/adapters';
import { resolvePdpGalleryImages } from '@/lib/product-view/variant-media';
import { VariantSelector } from './VariantSelector';
import type { VariantSelection } from './useVariantSelection';

interface ProductBuyBoxProps {
  product: PDPView;
  /** Lifted variant selection — owned by ProductHero so the gallery stays in sync. */
  selection: VariantSelection;
}

export function ProductBuyBox({ product, selection }: ProductBuyBoxProps) {
  const router = useRouter();
  const { addItem, isAdding, addError, resetAddError } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem: inCompare } = useCompare();
  const buyBoxRef = useRef<HTMLDivElement>(null);

  const { selections, selectedVariant, selectedVariantId, hasOptions, selectOption, selectVariant } =
    selection;

  const [quantity, setQuantity] = useState(1);
  // Cap the stepper at actual available stock (and any admin-set max order
  // qty) — it previously stopped only at a flat 99, so a shopper could pick
  // e.g. 20 units of a variant with 3 left, and Add to Cart would silently
  // fail and revert with zero explanation (the server correctly rejects it,
  // the UI just never told the customer why).
  const maxQuantity = Math.max(
    1,
    Math.min(
      selectedVariant?.inventory.quantity ?? 99,
      selectedVariant?.inventory.maxOrderQty || 99,
    ),
  );

  const wishlisted = selectedVariantId ? isWishlisted(selectedVariantId) : false;
  const compared = inCompare(product.id);
  const { price, compareAt, discount } = getDisplayPrice(product, selectedVariant);
  const thumb =
    (selectedVariantId
      ? resolvePdpGalleryImages(pdpMediaImages(product), selectedVariantId)[0]?.url
      : null) ?? pdpMediaImages(product)[0]?.url ?? null;

  // Clamp down if switching to a variant with less stock than the currently
  // selected quantity (e.g. picked qty 5 of Blue, then switched to Red which
  // only has 2 left).
  useEffect(() => {
    setQuantity((q) => Math.min(q, maxQuantity));
  }, [maxQuantity]);

  const handleAddToCart = () => {
    if (!selectedVariantId || !variantInStock(selectedVariant)) return;
    resetAddError();
    addItem({ variantId: selectedVariantId, quantity });
  };

  const handleBuyNow = () => {
    if (!selectedVariantId || !variantInStock(selectedVariant)) return;
    router.push(`/checkout?buyNowVariantId=${selectedVariantId}&buyNowQuantity=${quantity}`);
  };

  const handleWishlist = () => {
    if (!selectedVariantId || !selectedVariant) return;
    toggleWishlist({
      variantId: selectedVariantId,
      card: {
        id: product.id,
        slug: product.slug,
        name: product.general.name,
        brand: product.general.brand
          ? {
              id: product.general.brand.id,
              name: product.general.brand.name,
              slug: product.general.brand.slug,
            }
          : null,
        thumbnailUrl: thumb,
        pricing: {
          sellingPrice: selectedVariant.pricing?.sellingPrice ?? product.pricing?.sellingPrice ?? '0',
          // The selected variant's own MRP, with compare-at as the legacy
          // fallback — not the product-level value, which belongs to a
          // different SKU and would misprice the saved item.
          mrp: selectedVariant.pricing?.mrp ?? selectedVariant.pricing?.compareAtPrice ?? null,
          compareAtPrice: selectedVariant.pricing?.compareAtPrice ?? null,
          currency: 'INR' as const,
          discountPercent:
            selectedVariant.pricing?.discountPercent ?? product.pricing?.discountPercent ?? null,
        },
        inStock: Boolean(selectedVariant.inventory?.inStock),
        flags: product.general.flags,
        averageRating: product.reviews?.summary?.averageRating || null,
        reviewCount: product.reviews?.summary?.reviewCount ?? 0,
      },
    });
  };

  const handleCompare = () => {
    toggleCompare({
      productId: product.id,
      slug: product.slug,
      name: product.general.name,
      imageUrl: thumb,
      basePrice: selectedVariant?.pricing.sellingPrice ?? product.pricing.sellingPrice,
    });
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: product.general.name, url });
    } else {
      await navigator.clipboard.writeText(url);
    }
  };

  const resolvedProductDisplayTitle = product.general.name;

  const avgRating = product.reviews.summary.averageRating;
  const reviewCount = product.reviews.summary.reviewCount;

  // Distinct from "out of stock": the product itself may be fully available,
  // the shopper just hasn't finished picking every option axis (e.g. chose
  // Color but not Size) yet, so resolveVariant has nothing to resolve to.
  // Previously this fell through to variantInStock(undefined) === false and
  // showed "Notify Me — Coming Soon" on an in-stock product, which is wrong.
  const needsOptionSelection = hasOptions && !selectedVariant;
  const inStock = variantInStock(selectedVariant);

  return (
    <div ref={buyBoxRef} id="product-buy-box" className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          {product.general.brand && (
            <Link
              href={`/brands/${product.general.brand.slug}`}
              className="text-xs font-semibold uppercase tracking-[0.08em] text-surface-ink-muted hover:text-surface-ink"
            >
              {product.general.brand.name}
            </Link>
          )}
          <h1 className="text-heading-md font-semibold text-surface-ink sm:text-heading-lg">
            {resolvedProductDisplayTitle}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1 pt-1">
          <motion.button
            type="button"
            whileTap={wishlistHeart.tap}
            transition={wishlistHeart.transition}
            className="grid h-11 w-11 place-items-center text-surface-ink-muted transition-colors hover:text-surface-ink"
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={wishlisted}
            onClick={handleWishlist}
          >
            <Heart className={cn('h-[18px] w-[18px]', wishlisted && 'fill-joy-600 text-joy-600')} />
          </motion.button>
          <button
            type="button"
            className={cn(
              'grid h-11 w-11 place-items-center transition-colors hover:text-surface-ink',
              compared ? 'text-surface-ink' : 'text-surface-ink-muted',
            )}
            aria-label={compared ? 'Remove from compare' : 'Add to compare'}
            aria-pressed={compared}
            onClick={handleCompare}
          >
            <Scale className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            className="grid h-11 w-11 place-items-center text-surface-ink-muted transition-colors hover:text-surface-ink"
            aria-label="Share product"
            onClick={handleShare}
          >
            <Share2 className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      {/* Price immediately after name — first thing a buyer looks for after
          knowing what the product is. Reviews are secondary social proof. */}
      <ProductPricing price={price} compareAt={compareAt} discount={discount} />

      {reviewCount > 0 && (
        // Clickable: a rating is the shopper's shortcut to the reviews, and a
        // rating you cannot act on is decoration. Smooth-scrolls rather than
        // jumping, and never rewrites history.
        <button
          type="button"
          onClick={() =>
            document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
          className="flex items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2"
        >
          <RatingStars rating={avgRating} size="sm" />
          <span className="text-sm text-surface-ink-muted underline-offset-2 hover:underline">
            {avgRating.toFixed(1)} · {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
          </span>
        </button>
      )}

            <p aria-live="polite" className="flex items-center gap-1.5 text-sm font-medium">
        {needsOptionSelection ? (
          <span className="text-surface-ink-muted">Select options to check availability</span>
        ) : inStock ? (
          selectedVariant?.inventory.lowStock ? (
            <span className="text-joy-700">Only {selectedVariant.inventory.quantity} left</span>
          ) : (
            <span className="text-forest-600">✓ In Stock</span>
          )
        ) : (
          <span className="text-ember-600">Out of Stock</span>
        )}
      </p>

      {hasOptions ? (
        <VariantSelector
          variants={product.variants}
          selections={selections}
          onSelect={selectOption}
        />
      ) : product.variants.length > 1 ? (
        <div>
          <p className="mb-2 text-sm font-medium text-surface-ink">Select variant</p>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((variant) => (
              <button
                key={variant.id}
                type="button"
                disabled={!variant.inventory.inStock}
                onClick={() => selectVariant(variant)}
                className={cn(
                  'min-h-11 rounded-sm border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                  selectedVariantId === variant.id
                    ? 'border-surface-ink bg-surface-ink text-white'
                    : 'border-surface-ink/15 bg-white text-surface-ink hover:border-surface-ink/40',
                )}
              >
                {variant.sku}
                {!variant.inventory.inStock && ' (OOS)'}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {inStock ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 shrink-0 items-center rounded-sm border border-surface-ink/15">
              <button
                type="button"
                className="grid h-full w-10 place-items-center text-surface-ink transition-colors hover:bg-surface-mist disabled:opacity-30"
                onClick={() => {
                  resetAddError();
                  setQuantity((q) => Math.max(1, q - 1));
                }}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-9 text-center text-sm font-semibold tabular-nums text-surface-ink">
                {quantity}
              </span>
              <button
                type="button"
                className="grid h-full w-10 place-items-center text-surface-ink transition-colors hover:bg-surface-mist disabled:opacity-30"
                onClick={() => {
                  resetAddError();
                  setQuantity((q) => Math.min(maxQuantity, q + 1));
                }}
                disabled={quantity >= maxQuantity}
                aria-label="Increase quantity"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="text-sm text-surface-ink-muted">
              {formatPrice((Number(price) * quantity).toFixed(2))} total
            </span>
          </div>
          {addError ? (
            <p className="text-sm font-medium text-destructive" role="alert">
              {addError}
            </p>
          ) : null}
        </div>
      ) : null}

      {needsOptionSelection ? (
        <Button size="lg" className="h-12 w-full rounded-sm bg-spark-500 font-semibold text-surface-ink hover:bg-spark-600" disabled>
          Select Options
        </Button>
      ) : inStock ? (
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button
            size="lg"
            className="h-12 flex-1 rounded-sm border-none bg-spark-500 font-semibold text-surface-ink hover:bg-spark-600"
            onClick={handleBuyNow}
          >
            Buy Now
          </Button>
          <motion.div animate={isAdding ? cartBump : undefined} className="flex-1">
            <Button
              size="lg"
              variant="outline"
              className="h-12 w-full rounded-sm border-surface-ink/20 font-semibold text-surface-ink hover:border-surface-ink hover:bg-transparent"
              onClick={handleAddToCart}
              disabled={isAdding}
            >
              <ShoppingCart className="mr-2 h-4 w-4" />
              {isAdding ? 'Adding…' : 'Add to Cart'}
            </Button>
          </motion.div>
        </div>
      ) : (
        <Button size="lg" variant="outline" className="h-12 w-full rounded-sm" disabled>
          <Bell className="mr-2 h-4 w-4" /> Notify Me — Coming Soon
        </Button>
      )}

      {product.general.shortDescription && (
        <ShortDescription text={product.general.shortDescription} />
      )}
    </div>
  );
}

/**
 * Short description, capped at three lines above the fold.
 *
 * On a phone an untruncated blurb pushed the trust signals and offers off the
 * first screen for no gain — the full text is one tap away and repeated in the
 * Overview tab. The toggle only renders when the text is actually clamped, so
 * a one-line description carries no dangling "Read more".
 */
function ShortDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setClamped(el.scrollHeight > el.clientHeight + 1);
  }, [text]);

  return (
    <div className="space-y-1">
      <p
        ref={ref}
        className={cn('text-sm leading-relaxed text-surface-ink-muted', !expanded && 'line-clamp-3')}
      >
        {text}
      </p>
      {(clamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="text-sm font-semibold text-surface-ink underline underline-offset-2"
        >
          {expanded ? 'Read less' : 'Read more'}
        </button>
      )}
    </div>
  );
}
