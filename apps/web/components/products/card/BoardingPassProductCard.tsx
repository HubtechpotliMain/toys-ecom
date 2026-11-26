'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CardIcon } from './StarSprite';
import { calculateDiscount } from '@/lib/format';
import { cn } from '@/lib/utils';
import { canPrefetch } from '@/lib/network';
import { useCompareItem, useWishlistItem } from '@/hooks/use-card-actions';
import { useAddToCart } from '@/hooks/use-cart';
import { OptimizedImage } from '@/components/performance/OptimizedImage';
import { CardImage } from './CardImage';
import { IMAGE_SIZE_PRESETS } from '@/lib/image-utils';
import { ProductBadge } from './ProductBadge';
import { ProductRating } from './ProductRating';
import { ProductPrice } from './ProductPrice';
import { ProductDispatch } from './ProductDispatch';
import { useFreeDeliveryThreshold } from './DeliveryPolicyContext';
import { ProductCardActions } from './ProductCardActions';
import { ProductCardWishlist } from './ProductCardWishlist';
import {
  resolveBadge,
  resolveDispatch,
  resolveAgeLabel,
  resolveRating,
  type ProductCardProps,
} from './types';
import styles from './product-card.module.css';

/** Time (ms) the "Added ✓" state stays before reverting to "Add Cart" */
const ADDED_RESET_MS = 1400;

function isRealVariantId(id?: string): id is string {
  return Boolean(id && !id.startsWith('listing-'));
}

/**
 * Play Stage product card — boutique toy tile.
 * Premium hierarchy: image → brand → name → price → CTA → rating → dispatch → badge.
 * GPU-only animations · spring easing · slide-up Quick View · shimmer skeleton.
 */
export function BoardingPassProductCard({
  product,
  size = 'md',
  variant = 'boarding',
  showQuickView,
  showWishlist = true,
  showCompare = false,
  showBadge = true,
  priorityImage,
  priority = false,
  deferRender = false,
  defaultVariantId,
  onQuickView,
  onQuickAdd,
}: ProductCardProps) {
  const router = useRouter();
  // Add-only hook: a page renders dozens of cards (see useAddToCart).
  const { addItem, isAdding } = useAddToCart();
  const href = `/products/${product.slug}`;
  const variantId = defaultVariantId ?? `listing-${product.id}`;
  // One boolean each, not the whole wishlist and comparison (see use-card-actions).
  const { wishlisted, toggle: toggleWishlist } = useWishlistItem(variantId);
  const { compared, toggle: toggleCompare } = useCompareItem(product.id);

  // "Added ✓" micro-animation state
  const [added, setAdded] = useState(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Shimmer skeleton: hide once image loads
  const imageFrameRef = useRef<HTMLSpanElement>(null);
  const handleImageLoad = useCallback(() => {
    if (imageFrameRef.current) {
      imageFrameRef.current.setAttribute('data-loaded', 'true');
    }
  }, []);

  // Every source for this image failed, the original included: show the
  // neutral placeholder instead of the browser's broken-image icon.
  const [imageUnavailable, setImageUnavailable] = useState(false);
  const handleImageUnavailable = useCallback(() => setImageUnavailable(true), []);

  const eager = priorityImage ?? priority;
  const isCatalog = variant === 'catalog';
  const isList = variant === 'list';
  // List rows are already information-dense — Quick View adds nothing there
  // unless a caller explicitly wires one up.
  const quickViewEnabled = showQuickView ?? ((isCatalog || Boolean(onQuickView)) && !isList);

  const discount = useMemo(
    () => calculateDiscount(product.pricing?.sellingPrice, product.pricing?.compareAtPrice),
    [product.pricing?.sellingPrice, product.pricing?.compareAtPrice],
  );
  const rating = useMemo(() => resolveRating(product), [product]);
  const badge = useMemo(() => resolveBadge(product), [product]);
  const freeDeliveryThreshold = useFreeDeliveryThreshold();
  const dispatch = useMemo(
    () => resolveDispatch(product, freeDeliveryThreshold),
    [product, freeDeliveryThreshold],
  );

  const handleWishlist = useCallback(() => {
    toggleWishlist({
      variantId,
      card: {
        id: product.id,
        slug: product.slug,
        name: product.name,
        brand: product.brand,
        thumbnailUrl: product.thumbnailUrl,
        pricing: product.pricing,
        inStock: product.inStock,
        flags: product.flags,
        averageRating: product.averageRating,
        reviewCount: product.reviewCount,
      },
    });
  }, [product, toggleWishlist, variantId]);

  const handleCompare = useCallback(() => {
    toggleCompare({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      imageUrl: product.thumbnailUrl,
      basePrice: product.pricing?.sellingPrice ?? '0',
    });
  }, [product, toggleCompare]);

  const handleAddToCart = useCallback(() => {
    if (dispatch.ctaDisabled) return;

    if (onQuickAdd) {
      onQuickAdd();
    } else if (isRealVariantId(defaultVariantId)) {
      addItem({ variantId: defaultVariantId, quantity: 1 });
    } else {
      router.push(href);
    }

    // Trigger "Added ✓" micro-animation (only when we actually add, not navigate)
    if (!dispatch.ctaDisabled && (onQuickAdd || isRealVariantId(defaultVariantId))) {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
      setAdded(true);
      addedTimerRef.current = setTimeout(() => {
        setAdded(false);
        addedTimerRef.current = null;
      }, ADDED_RESET_MS);
    }
  }, [addItem, defaultVariantId, dispatch.ctaDisabled, href, onQuickAdd, router]);

  // The product page is fetched ahead when the shopper shows intent with a
  // MOUSE (pointer over the card) or the keyboard (focus), not when the card
  // merely scrolls into view. A finger gives no such signal: every scroll
  // swipe starts with a touch on some card, and "prefetch on touch start"
  // measured 112 fetches (2.4 MB) in 112 swipes. A tap navigates anyway.
  const warmedUp = useRef(false);
  const warmUp = useCallback(() => {
    if (warmedUp.current || !canPrefetch()) return;
    warmedUp.current = true;
    router.prefetch(href);
  }, [href, router]);
  const warmUpOnHover = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') warmUp();
    },
    [warmUp],
  );

  const handleQuickView = useCallback(() => {
    if (onQuickView) {
      onQuickView();
      return;
    }
    router.push(href);
  }, [href, onQuickView, router]);

  const sizeClass =
    size === 'sm' ? styles.cardSm : size === 'lg' ? styles.cardLg : undefined;

  const showRating = rating != null && rating > 0;
  // The one-line slot under the title: stars when there are enough reviews,
  // otherwise who the toy is for ("Ages 3–5": the first thing a gift buyer
  // checks), otherwise the category. One line whichever it is, so the card
  // keeps its height.
  const ageLabel = showRating ? null : resolveAgeLabel(product);
  const showCategoryMeta = !showRating && !ageLabel && Boolean(product.categoryName?.trim());

  // Optional second/hover image — gated so it's a no-op when not provided
  // Cast to any-extended type to avoid requiring a schema change right now
  const hoverImageUrl = (product as ProductCardProps['product'] & { hoverImageUrl?: string })
    .hoverImageUrl;

  return (
    <article
      className={cn(styles.card, isCatalog && styles.cardCatalog, isList && styles.cardList, sizeClass, deferRender && 'cv-auto-card')}
      onPointerEnter={warmUpOnHover}
      onFocus={warmUp}
    >
      <div className={styles.media}>
        {/* Image is not its own link: the title carries the single stretched
            anchor (see .titleLink::after) so the whole card is clickable while
            keeping just one focusable link per card for accessibility. */}
        <span className={styles.imageWrap}>
          {product.thumbnailUrl && !imageUnavailable ? (
            <span className={styles.imageFrame} ref={imageFrameRef}>
              {/* Primary image: the 320/640px renditions stored at upload,
                  falling back to the original if one is missing. */}
              <CardImage
                src={product.thumbnailUrl}
                thumbnail={product.thumbnail}
                alt={product.name}
                sizes={IMAGE_SIZE_PRESETS.productCard}
                className={styles.image}
                priority={eager}
                onLoad={handleImageLoad}
                onUnavailable={handleImageUnavailable}
              />
              {/* Hover/second image — fades in on desktop hover if available */}
              {hoverImageUrl ? (
                <OptimizedImage
                  src={hoverImageUrl}
                  alt={`${product.name} — alternate view`}
                  fill
                  sizes={IMAGE_SIZE_PRESETS.productCard}
                  className={styles.imageHover}
                  aria-hidden
                />
              ) : null}
            </span>
          ) : (
            <span className={styles.mediaPlaceholder} aria-hidden />
          )}
        </span>

        <div className={styles.topBar}>
          {showBadge && badge ? <ProductBadge kind={badge} /> : <span />}
          {showWishlist ? (
            <ProductCardWishlist active={wishlisted} onToggle={handleWishlist} />
          ) : null}
        </div>

        {showCompare ? (
          <button
            type="button"
            className={cn(styles.compare, compared && styles.compareActive)}
            aria-label={compared ? 'Remove from compare' : 'Add to compare'}
            aria-pressed={compared}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleCompare();
            }}
          >
            <CardIcon name="scale" className="h-3.5 w-3.5" />
          </button>
        ) : null}

        {quickViewEnabled ? (
          <div className={styles.quickView}>
            <button
              type="button"
              className={styles.quickViewBtn}
              aria-label={`Quick view ${product.name}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleQuickView();
              }}
            >
              <CardIcon name="eye" className="h-3.5 w-3.5" />
              Quick View
            </button>
          </div>
        ) : null}
      </div>

      <div className={styles.body}>
        {/* Brand always above title — never truncate */}
        {product.brand?.name ? <p className={styles.brand}>{product.brand.name}</p> : null}

        <h3 className={styles.title}>
          <Link href={href} className={styles.titleLink} prefetch={false}>
            {product.name}
          </Link>
        </h3>

        {/* Always there, even when empty: every card then has the same rows and
            the same height, so a row of placeholders is exactly as tall as the
            products that replace it. */}
        <div className={styles.metaRow}>
          {showRating ? (
            <ProductRating rating={rating} reviewCount={product.reviewCount} />
          ) : ageLabel ? (
            <p className={styles.metaLine}>{ageLabel}</p>
          ) : showCategoryMeta ? (
            <p className={styles.metaLine}>{product.categoryName}</p>
          ) : (
            <p className={styles.metaLine} aria-hidden>
              &nbsp;
            </p>
          )}
        </div>

        <ProductPrice
          price={product.pricing?.sellingPrice ?? '0'}
          compareAtPrice={product.pricing?.compareAtPrice}
          discountPercent={discount}
        />

        <ProductDispatch
          eta={dispatch.label}
          freeDelivery={dispatch.freeDelivery}
          tone={dispatch.tone}
        />
      </div>

      {/* aria-live region announces cart change to screen readers */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {added ? `${product.name} added to cart` : ''}
      </div>

      <ProductCardActions
        onAddToCart={handleAddToCart}
        adding={isAdding}
        added={added}
        disabled={dispatch.ctaDisabled}
        label={isAdding ? 'Adding' : dispatch.ctaLabel}
      />
    </article>
  );
}
