'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Heart, Minus, Plus, Scale, Share2, ShoppingCart, Star } from 'lucide-react';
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
import { ProductTitle, ShortDescription } from './ProductBuyBoxParts';
import { useVariantInCart } from './purchase-state';
import { pdpMediaImages } from '@/lib/product-view/adapters';
import { resolvePdpGalleryImages } from '@/lib/product-view/variant-media';
import { VariantSelector } from './VariantSelector';
import type { VariantSelection } from './useVariantSelection';

interface ProductBuyBoxProps {
  product: PDPView;
  /** Lifted variant selection — owned by ProductHero so the gallery stays in sync. */
  selection: VariantSelection;
  /** Lifted too, so the sticky bar buys the quantity chosen here. */
  quantity: number;
  onQuantityChange: (next: number | ((prev: number) => number)) => void;
}

/** Plain 44px icon buttons: the brand row's actions, quiet next to the title. */
const ICON_BUTTON =
  'grid h-11 w-11 place-items-center rounded-full text-surface-ink-muted transition-colors hover:bg-surface-mist hover:text-surface-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface-ink';

const CHIP = 'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold';

export function ProductBuyBox({ product, selection, quantity, onQuantityChange }: ProductBuyBoxProps) {
  const router = useRouter();
  const { addItem, isAdding, addError, resetAddError } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem: inCompare } = useCompare();
  const [shareNote, setShareNote] = useState<string | null>(null);

  const { selections, selectedVariant, selectedVariantId, hasOptions, selectOption, selectVariant } =
    selection;
  const inCart = useVariantInCart(selectedVariantId);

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
    onQuantityChange((q) => Math.min(q, maxQuantity));
  }, [maxQuantity, onQuantityChange]);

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

  // Most shares from an Indian phone go to WhatsApp, which shows `text` above
  // the link preview — so the message carries the name and the price. A
  // dismissed share sheet rejects with AbortError; that is the shopper changing
  // their mind, not an error. Without the Web Share API the link is copied and
  // the shopper is told so (it used to copy silently).
  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: product.general.name,
          text: `${product.general.name} – ${formatPrice(price)} at Khilona Junction`,
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote('Link copied');
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setShareNote('Could not share. Copy the link from the address bar.');
    }
    window.setTimeout(() => setShareNote(null), 2500);
  };

  const avgRating = product.reviews.summary.averageRating;
  const reviewCount = product.reviews.summary.reviewCount;

  // Distinct from "out of stock": the product itself may be fully available,
  // the shopper just hasn't finished picking every option axis (e.g. chose
  // Color but not Size) yet, so resolveVariant has nothing to resolve to.
  const needsOptionSelection = hasOptions && !selectedVariant;
  const inStock = variantInStock(selectedVariant);

  // Data-backed chips only. A product without the fact shows no chip — never a
  // filler one. The age chip is neutral; colour is kept for the rare merchandising
  // flags, so it still means something when it appears.
  const ageLabel = formatAgeRangeMonths(product.general.ageMin, product.general.ageMax, {
    style: 'pdp',
  });
  const flags = product.general.flags;
  const hasChips = reviewCount > 0 || ageLabel || flags?.bestSeller || flags?.trending || flags?.newArrival;

  return (
    <div id="product-buy-box" className="space-y-4">
      <div className="space-y-2">
        {/* Brand and the actions share one row, so the title below gets the
            full width — squeezed next to three icons it wrapped to four lines
            on a 375px phone. Compare is a desk-side habit; on a phone it was a
            third icon nobody used, so it starts at md. */}
        <div className="-mr-2 flex items-center justify-between gap-3">
          {product.general.brand ? (
            <Link
              href={`/brands/${product.general.brand.slug}`}
              className="min-w-0 truncate py-2 text-xs font-semibold uppercase tracking-[0.08em] text-trust-600 hover:underline"
            >
              {product.general.brand.name}
            </Link>
          ) : (
            <span />
          )}

          <div className="flex shrink-0 items-center">
            <motion.button
              type="button"
              whileTap={wishlistHeart.tap}
              transition={wishlistHeart.transition}
              className={cn(ICON_BUTTON, wishlisted && 'text-joy-600 hover:text-joy-600')}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              aria-pressed={wishlisted}
              onClick={handleWishlist}
            >
              <Heart className={cn('h-5 w-5', wishlisted && 'fill-current')} aria-hidden />
            </motion.button>
            <button
              type="button"
              className={cn(ICON_BUTTON, 'hidden md:grid', compared && 'text-surface-ink')}
              aria-label={compared ? 'Remove from compare' : 'Add to compare'}
              aria-pressed={compared}
              onClick={handleCompare}
            >
              <Scale className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" className={ICON_BUTTON} aria-label="Share product" onClick={handleShare}>
              <Share2 className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
        <p role="status" className={cn('text-xs font-medium text-surface-ink', !shareNote && 'sr-only')}>
          {shareNote}
        </p>

        <ProductTitle name={product.general.name} />

        {hasChips ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {reviewCount > 0 && (
              // A rating is the shopper's shortcut to the reviews: smooth-scrolls
              // rather than jumping, and never rewrites history.
              <button
                type="button"
                onClick={() =>
                  document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="-my-2 inline-flex min-h-11 items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface-ink"
              >
                <span className="inline-flex items-center gap-0.5 rounded bg-forest-600 px-1.5 py-0.5 text-xs font-bold text-white">
                  {avgRating.toFixed(1)}
                  <Star className="h-3 w-3 fill-current" aria-hidden />
                </span>
                <span className="text-xs font-medium text-surface-ink-muted underline underline-offset-2">
                  {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                </span>
              </button>
            )}
            {flags?.bestSeller && <span className={cn(CHIP, 'bg-spark-500 text-surface-ink')}>Bestseller</span>}
            {flags?.trending && !flags?.bestSeller && (
              <span className={cn(CHIP, 'bg-joy-50 text-joy-700')}>Trending</span>
            )}
            {flags?.newArrival && <span className={cn(CHIP, 'bg-forest-500/10 text-forest-600')}>New arrival</span>}
            {ageLabel && <span className={cn(CHIP, 'bg-surface-mist text-surface-ink')}>Age {ageLabel}</span>}
          </div>
        ) : null}
      </div>

      {/* Price immediately after name — first thing a buyer looks for after
          knowing what the product is. */}
      <ProductPricing price={price} compareAt={compareAt} discount={discount} />

      <p aria-live="polite" className="text-sm font-semibold">
        {needsOptionSelection ? (
          <span className="font-medium text-surface-ink-muted">Select options to check availability</span>
        ) : inStock ? (
          // Real stock facts only: no "Hurry", no pulsing dot. The count is
          // the urgency, and it is true.
          selectedVariant?.inventory.lowStock ? (
            <span className="text-joy-700">Only {selectedVariant.inventory.quantity} left in stock</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-forest-600">
              <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden /> In stock
            </span>
          )
        ) : (
          <span className="text-surface-ink">Out of stock</span>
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

      {/* The sticky mobile bar watches this block: it slides away while these
          buttons are on screen, so the shopper never sees two pairs of Add to
          Cart / Buy Now at the same time. */}
      <div id="pdp-primary-cta" className="space-y-3">
        {inStock ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3">
              <span id="pdp-qty-label" className="text-sm font-medium text-surface-ink">
                Quantity
              </span>
              <div
                role="group"
                aria-labelledby="pdp-qty-label"
                className="flex h-11 shrink-0 items-center rounded-lg border border-surface-ink/15 bg-white"
              >
                <button
                  type="button"
                  className="grid h-full w-11 place-items-center rounded-l-lg text-surface-ink transition-colors hover:bg-surface-mist disabled:opacity-30"
                  onClick={() => {
                    resetAddError();
                    onQuantityChange((q) => Math.max(1, q - 1));
                  }}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-4 w-4" aria-hidden />
                </button>
                <span aria-live="polite" className="w-8 text-center text-sm font-bold tabular-nums text-surface-ink">
                  {quantity}
                </span>
                <button
                  type="button"
                  className="grid h-full w-11 place-items-center rounded-r-lg text-surface-ink transition-colors hover:bg-surface-mist disabled:opacity-30"
                  onClick={() => {
                    resetAddError();
                    onQuantityChange((q) => Math.min(maxQuantity, q + 1));
                  }}
                  disabled={quantity >= maxQuantity}
                  aria-label="Increase quantity"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                </button>
              </div>
              {quantity > 1 ? (
                <span className="text-sm text-surface-ink-muted">
                  Total{' '}
                  <strong className="font-semibold text-surface-ink">
                    {formatPrice((Number(price) * quantity).toFixed(2))}
                  </strong>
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
          <Button size="lg" variant="outline" className="h-12 w-full rounded-lg font-semibold" disabled>
            Select options
          </Button>
        ) : inStock ? (
          // Same order as the sticky bar (cart left, buy right) so the two
          // never swap places under the shopper's thumb.
          <div className="flex gap-2.5">
            {inCart ? (
              // After a successful add the mini cart opens; this is what the
              // shopper sees once it closes — where to go next, instead of a
              // second "Add to Cart" that would quietly add another unit.
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 min-w-0 flex-1 rounded-lg border-2 border-forest-600 bg-white px-3 font-bold text-forest-600 hover:bg-forest-500/10"
              >
                <Link href="/cart">
                  <span className="truncate">Go to cart</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                </Link>
              </Button>
            ) : (
              <motion.div animate={isAdding ? cartBump : undefined} className="min-w-0 flex-1">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 w-full rounded-lg border-2 border-surface-ink bg-white px-3 font-bold text-surface-ink hover:bg-surface-mist"
                  onClick={handleAddToCart}
                  disabled={isAdding}
                >
                  <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="truncate">{isAdding ? 'Adding…' : 'Add to Cart'}</span>
                </Button>
              </motion.div>
            )}
            <Button
              size="lg"
              className="h-12 min-w-0 flex-1 rounded-lg border-none bg-spark-500 px-3 font-bold text-surface-ink hover:bg-spark-400"
              onClick={handleBuyNow}
            >
              <span className="truncate">Buy Now</span>
            </Button>
          </div>
        ) : (
          // There is no back-in-stock alert to sign up for, so the button
          // offers what the site can really do: keep the toy in the wishlist.
          <Button
            size="lg"
            variant="outline"
            className="h-12 w-full rounded-lg border-2 border-surface-ink font-bold text-surface-ink"
            onClick={handleWishlist}
            aria-pressed={wishlisted}
          >
            <Heart className={cn('h-4 w-4', wishlisted && 'fill-current text-joy-600')} aria-hidden />
            {wishlisted ? 'Saved to wishlist' : 'Save to wishlist'}
          </Button>
        )}
      </div>

      {product.general.shortDescription && (
        <ShortDescription text={product.general.shortDescription} />
      )}
    </div>
  );
}
