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
import { getDisplayPrice, variantInStock, splitProductTitle } from './utils';
import { ProductPricing } from './ProductPricing';
import { pdpMediaImages } from '@/lib/product-view/adapters';
import { VariantSelector, extractOptions, resolveVariant } from './VariantSelector';

interface ProductBuyBoxProps {
  product: PDPView;
  onVariantChange?: (variantId: string) => void;
}

export function ProductBuyBox({ product, onVariantChange }: ProductBuyBoxProps) {
  const router = useRouter();
  const { addItem, isAdding, addError, resetAddError } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem: inCompare } = useCompare();
  const buyBoxRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => extractOptions(product.variants), [product.variants]);
  const hasOptions = options.length > 0;

  const defaultVariant =
    product.variants.find((v) => v.isDefault && v.inventory?.inStock) ??
    product.variants.find((v) => v.inventory?.inStock) ??
    product.variants[0];

  const [selections, setSelections] = useState<Record<string, string>>(() => {
    if (!defaultVariant || !hasOptions) return {};
    return { ...defaultVariant.attributes };
  });

  const selectedVariant = hasOptions
    ? resolveVariant(product.variants, selections)
    : defaultVariant;
  const selectedVariantId = selectedVariant?.id ?? '';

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
  const thumb = pdpMediaImages(product)[0]?.url ?? null;

  useEffect(() => {
    // Always sync — including the empty-string "no variant currently
    // resolved" case. The previous `if (selectedVariantId)` guard meant that
    // once a shopper changed from a valid combination to an incomplete one
    // (e.g. picked a new Color that has no matching Size yet), the parent's
    // (and therefore the mobile ProductStickyBar's) selectedVariantId stayed
    // stuck on the last valid variant — risking the sticky bar's Buy Now
    // adding a variant the shopper had since moved away from.
    onVariantChange?.(selectedVariantId);
  }, [selectedVariantId, onVariantChange]);

  // Clamp down if switching to a variant with less stock than the currently
  // selected quantity (e.g. picked qty 5 of Blue, then switched to Red which
  // only has 2 left).
  useEffect(() => {
    setQuantity((q) => Math.min(q, maxQuantity));
  }, [maxQuantity]);

  const handleOptionSelect = (optionCode: string, value: string) => {
    setSelections((prev) => ({ ...prev, [optionCode]: value }));
  };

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
          mrp: selectedVariant.pricing?.mrp ?? product.pricing?.mrp ?? null,
          compareAtPrice:
            selectedVariant.pricing?.compareAtPrice ?? product.pricing?.compareAtPrice ?? null,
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

  // Catalogue names are SEO strings, not headings — see splitProductTitle().
  // The full name still lives in the <h1> text content (visually hidden tail)
  // so search engines and screen readers get it verbatim.
  const { display: displayTitle, highlights: titleHighlights } = useMemo(
    () => splitProductTitle(product.general.name),
    [product.general.name],
  );
  const titleRemainder = product.general.name.startsWith(displayTitle)
    ? product.general.name.slice(displayTitle.length).trim()
    : null;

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
          <h1 className="font-display text-xl font-bold leading-snug tracking-tight text-surface-ink sm:text-[1.75rem]">
            {displayTitle}
            {titleRemainder ? <span className="sr-only"> {titleRemainder}</span> : null}
          </h1>
          {titleHighlights.length > 0 && (
            <p className="text-[13px] leading-snug text-surface-ink-muted">
              {titleHighlights.join(' · ')}
            </p>
          )}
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
        <div className="flex items-center gap-2">
          <RatingStars rating={avgRating} size="sm" />
          <span className="text-sm text-surface-ink-muted">
            {avgRating.toFixed(1)} ({reviewCount} reviews)
          </span>
        </div>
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
          onSelect={handleOptionSelect}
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
                onClick={() => setSelections(variant.attributes)}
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
        <p className="text-surface-ink-muted">{product.general.shortDescription}</p>
      )}
    </div>
  );
}
