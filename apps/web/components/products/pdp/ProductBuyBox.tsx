'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Award,
  Baby,
  Bell,
  Flame,
  Heart,
  Minus,
  Plus,
  Scale,
  Share2,
  ShoppingCart,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cartBump, wishlistHeart } from '@repo/ui/motion';
import type { PDPView } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompare } from '@/hooks/use-compare';
import { formatPrice } from '@/lib/format';
import { formatAgeRangeMonths } from '@/lib/format-age';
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
          // Already resolved by the API for this exact variant, so the saved
          // item carries the same pair the shopper saw on the page.
          mrp: selectedVariant.pricing?.mrp ?? null,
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

  // Small, data-backed badges under the title. Each one only renders when the
  // product actually carries the fact, so a sparse product shows fewer chips
  // rather than invented ones.
  const ageLabel = formatAgeRangeMonths(product.general.ageMin, product.general.ageMax, {
    style: 'pdp',
  });
  const flags = product.general.flags;

  return (
    <div ref={buyBoxRef} id="product-buy-box" className="space-y-4">
      <div className="space-y-2">
        {/* Brand and the three actions share one row, so the title below gets
            the full width. Squeezed next to three icons it wrapped to four
            lines on a 375px phone. */}
        <div className="flex items-center justify-between gap-3">
          {product.general.brand ? (
            <Link
              href={`/brands/${product.general.brand.slug}`}
              className="block min-w-0 truncate text-xs font-bold uppercase tracking-[0.08em] text-trust-600 hover:underline"
            >
              {product.general.brand.name}
            </Link>
          ) : (
            <span />
          )}

          <div className="-mr-1 flex shrink-0 items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={wishlistHeart.tap}
              transition={wishlistHeart.transition}
              className={cn(
                'grid h-10 w-10 place-items-center rounded-full border bg-white shadow-sm transition-colors',
                wishlisted
                  ? 'border-joy-600/30 text-joy-600'
                  : 'border-surface-ink/10 text-surface-ink-muted hover:text-surface-ink',
              )}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              aria-pressed={wishlisted}
              onClick={handleWishlist}
            >
              <Heart className={cn('h-[18px] w-[18px]', wishlisted && 'fill-joy-600 text-joy-600')} />
            </motion.button>
            <button
              type="button"
              className={cn(
                'grid h-10 w-10 place-items-center rounded-full border bg-white shadow-sm transition-colors hover:text-surface-ink',
                compared
                  ? 'border-surface-ink/40 text-surface-ink'
                  : 'border-surface-ink/10 text-surface-ink-muted',
              )}
              aria-label={compared ? 'Remove from compare' : 'Add to compare'}
              aria-pressed={compared}
              onClick={handleCompare}
            >
              <Scale className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-full border border-surface-ink/10 bg-white text-surface-ink-muted shadow-sm transition-colors hover:text-surface-ink"
              aria-label="Share product"
              onClick={handleShare}
            >
              <Share2 className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        <h1 className="text-[1.3125rem] font-bold leading-snug text-surface-ink sm:text-heading-lg sm:font-semibold">
          {resolvedProductDisplayTitle}
        </h1>

        {(reviewCount > 0 || ageLabel || flags?.bestSeller || flags?.trending || flags?.newArrival) && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {reviewCount > 0 && (
              // Clickable: a rating is the shopper's shortcut to the reviews.
              // Smooth-scrolls rather than jumping, and never rewrites history.
              <button
                type="button"
                onClick={() =>
                  document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="inline-flex items-center gap-1.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2"
              >
                <span className="inline-flex items-center gap-0.5 rounded-md bg-forest-600 px-1.5 py-0.5 text-xs font-bold text-white">
                  {avgRating.toFixed(1)}
                  <Star className="h-3 w-3 fill-current" aria-hidden />
                </span>
                <span className="text-xs font-medium text-surface-ink-muted underline-offset-2 hover:underline">
                  {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                </span>
              </button>
            )}
            {flags?.bestSeller && (
              <span className="inline-flex items-center gap-1 rounded-full bg-spark-500 px-2.5 py-1 text-[0.6875rem] font-bold text-surface-ink">
                <Award className="h-3.5 w-3.5" aria-hidden /> Bestseller
              </span>
            )}
            {flags?.trending && !flags?.bestSeller && (
              <span className="inline-flex items-center gap-1 rounded-full bg-joy-50 px-2.5 py-1 text-[0.6875rem] font-bold text-joy-700">
                <Flame className="h-3.5 w-3.5" aria-hidden /> Trending
              </span>
            )}
            {flags?.newArrival && (
              <span className="inline-flex items-center gap-1 rounded-full bg-forest-500/10 px-2.5 py-1 text-[0.6875rem] font-bold text-forest-600">
                <Sparkles className="h-3.5 w-3.5" aria-hidden /> New arrival
              </span>
            )}
            {ageLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-trust-500/10 px-2.5 py-1 text-[0.6875rem] font-bold text-trust-700">
                <Baby className="h-3.5 w-3.5" aria-hidden /> {ageLabel}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Price immediately after name — first thing a buyer looks for after
          knowing what the product is. */}
      <ProductPricing price={price} compareAt={compareAt} discount={discount} />

      <p aria-live="polite" className="flex items-center gap-1.5 text-sm font-semibold">
        {needsOptionSelection ? (
          <span className="text-surface-ink-muted">Select options to check availability</span>
        ) : inStock ? (
          selectedVariant?.inventory.lowStock ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-joy-50 px-2.5 py-1 text-joy-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-joy-600" aria-hidden />
              Hurry, only {selectedVariant.inventory.quantity} left
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-forest-600">
              <span className="h-2 w-2 rounded-full bg-forest-600" aria-hidden />
              In stock, ready to ship
            </span>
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
                  'min-h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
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

      {/* The sticky mobile bar watches this block: it only slides in once these
          buttons have scrolled off screen, so the shopper never sees two pairs
          of Add to Cart / Buy Now at the same time. */}
      <div id="pdp-primary-cta" className="space-y-3">
        {inStock ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-surface-ink">Qty</span>
              <div className="flex h-10 shrink-0 items-center rounded-full border border-surface-ink/15 bg-white">
                <button
                  type="button"
                  className="grid h-full w-10 place-items-center rounded-l-full text-surface-ink transition-colors hover:bg-surface-mist disabled:opacity-30"
                  onClick={() => {
                    resetAddError();
                    setQuantity((q) => Math.max(1, q - 1));
                  }}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-bold tabular-nums text-surface-ink">
                  {quantity}
                </span>
                <button
                  type="button"
                  className="grid h-full w-10 place-items-center rounded-r-full text-surface-ink transition-colors hover:bg-surface-mist disabled:opacity-30"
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
              {quantity > 1 ? (
                <span className="text-sm text-surface-ink-muted">
                  Total <strong className="font-semibold text-surface-ink">{formatPrice((Number(price) * quantity).toFixed(2))}</strong>
                </span>
              ) : null}
            </div>
            {addError ? (
              <p className="text-sm font-medium text-destructive" role="alert">
                {addError}
              </p>
            ) : null}
          </div>
        ) : null}

        {needsOptionSelection ? (
          <Button
            size="lg"
            className="h-12 w-full rounded-xl bg-spark-500 font-semibold text-surface-ink hover:bg-spark-600"
            disabled
          >
            Select Options
          </Button>
        ) : inStock ? (
          // Same order as the sticky bar (cart left, buy right) so the two
          // never swap places under the shopper's thumb.
          <div className="flex gap-2.5">
            <motion.div animate={isAdding ? cartBump : undefined} className="min-w-0 flex-1">
              <Button
                size="lg"
                variant="outline"
                className="h-12 w-full rounded-xl border-2 border-surface-ink bg-white px-3 font-bold text-surface-ink hover:bg-surface-mist"
                onClick={handleAddToCart}
                disabled={isAdding}
              >
                <ShoppingCart className="h-4 w-4 shrink-0" />
                <span className="truncate">{isAdding ? 'Adding…' : 'Add to Cart'}</span>
              </Button>
            </motion.div>
            <Button
              size="lg"
              className="h-12 min-w-0 flex-1 rounded-xl border-none bg-spark-500 px-3 font-bold text-surface-ink shadow-[0_8px_18px_-8px_rgba(184,148,0,0.9)] hover:bg-spark-400"
              onClick={handleBuyNow}
            >
              <Zap className="h-4 w-4 shrink-0 fill-current" />
              <span className="truncate">Buy Now</span>
            </Button>
          </div>
        ) : (
          <Button size="lg" variant="outline" className="h-12 w-full rounded-xl" disabled>
            <Bell className="mr-2 h-4 w-4" /> Notify Me — Coming Soon
          </Button>
        )}
      </div>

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
