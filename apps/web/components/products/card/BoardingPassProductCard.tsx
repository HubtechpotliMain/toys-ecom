'use client';

import { useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Eye, Scale } from 'lucide-react';
import { calculateDiscount } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompare } from '@/hooks/use-compare';
import { useCart } from '@/hooks/use-cart';
import { OptimizedImage } from '@/components/performance/OptimizedImage';
import { IMAGE_SIZE_PRESETS } from '@/lib/image-utils';
import { RailwayDivider } from './RailwayDivider';
import { ProductBadge } from './ProductBadge';
import { ProductRating } from './ProductRating';
import { ProductPrice } from './ProductPrice';
import { ProductDispatch } from './ProductDispatch';
import { ProductCardActions } from './ProductCardActions';
import { ProductCardWishlist } from './ProductCardWishlist';
import {
  resolveBadge,
  resolveDispatch,
  resolveRating,
  type ProductCardProps,
} from './types';
import styles from './product-card.module.css';

const TRUST_ITEMS = ['Genuine Product', 'Secure Payment', 'Easy Returns'] as const;

function isRealVariantId(id?: string): id is string {
  return Boolean(id && !id.startsWith('listing-'));
}

/**
 * Flagship Luxury Boarding Pass product card — Khilona Junction.
 * Familiar CTAs (Add to Cart / Buy Now) with railway-branded supporting UI.
 */
export function BoardingPassProductCard({
  product,
  size = 'md',
  showQuickView,
  showWishlist = true,
  showCompare = false,
  showBadge = true,
  priorityImage,
  priority = false,
  defaultVariantId,
  onQuickView,
  onQuickAdd,
  onBuyNow,
}: ProductCardProps) {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const { addItem, isAdding } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem } = useCompare();

  const href = `/products/${product.slug}`;
  const variantId = defaultVariantId ?? `listing-${product.id}`;
  const wishlisted = isWishlisted(variantId);
  const compared = hasItem(product.id);
  const eager = priorityImage ?? priority;
  const quickViewEnabled = showQuickView ?? Boolean(onQuickView);

  const discount = useMemo(
    () => calculateDiscount(product.basePrice, product.compareAtPrice),
    [product.basePrice, product.compareAtPrice],
  );
  const rating = useMemo(() => resolveRating(product), [product]);
  const badge = useMemo(() => resolveBadge(product), [product]);
  const dispatchEta = useMemo(() => resolveDispatch(product), [product]);

  const handleWishlist = useCallback(() => {
    toggleWishlist({
      variantId,
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      price: product.basePrice,
      compareAtPrice: product.compareAtPrice,
      imageUrl: product.imageUrl,
      brandName: product.brandName,
    });
  }, [product, toggleWishlist, variantId]);

  const handleCompare = useCallback(() => {
    toggleCompare({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      imageUrl: product.imageUrl,
      basePrice: product.basePrice,
    });
  }, [product, toggleCompare]);

  const handleAddToCart = useCallback(() => {
    if (onQuickAdd) {
      onQuickAdd();
      return;
    }
    if (isRealVariantId(defaultVariantId)) {
      addItem({ variantId: defaultVariantId, quantity: 1 });
      return;
    }
    router.push(href);
  }, [addItem, defaultVariantId, href, onQuickAdd, router]);

  const handleBuyNow = useCallback(() => {
    if (onBuyNow) {
      onBuyNow();
      return;
    }
    if (isRealVariantId(defaultVariantId)) {
      addItem({ variantId: defaultVariantId, quantity: 1 });
      router.push('/checkout');
      return;
    }
    router.push(href);
  }, [addItem, defaultVariantId, href, onBuyNow, router]);

  const sizeClass =
    size === 'sm' ? styles.cardSm : size === 'lg' ? styles.cardLg : undefined;

  return (
    <motion.article
      className={cn(styles.card, sizeClass)}
      initial="rest"
      whileHover="hover"
      animate="rest"
      variants={{
        rest: { y: 0, scale: 1 },
        hover: shouldReduceMotion
          ? { y: 0, scale: 1 }
          : { y: -10, scale: 1.02, transition: { duration: 0.3, ease: 'easeOut' } },
      }}
    >
      <div className={styles.media}>
        <Link href={href} className={styles.mediaLink} aria-label={`View ${product.name}`}>
          <span className={styles.imageWrap}>
            {product.imageUrl ? (
              <OptimizedImage
                src={product.imageUrl}
                alt={product.name}
                fill
                sizes={IMAGE_SIZE_PRESETS.productCard}
                className={styles.image}
                priority={eager}
              />
            ) : (
              <span className={styles.mediaPlaceholder} aria-hidden />
            )}
          </span>
        </Link>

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
            <Scale className="h-3.5 w-3.5" />
          </button>
        ) : null}

        {quickViewEnabled && onQuickView ? (
          <button
            type="button"
            className={styles.quickView}
            aria-label={`Quick view ${product.name}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onQuickView();
            }}
          >
            <span className={styles.wishlist}>
              <Eye className={styles.wishlistIcon} />
            </span>
          </button>
        ) : null}
      </div>

      <RailwayDivider />

      <div className={styles.body}>
        {product.brandName ? <p className={styles.brand}>{product.brandName}</p> : null}
        <h3 className={styles.title}>
          <Link href={href} className={styles.titleLink}>
            {product.name}
          </Link>
        </h3>

        {rating != null && rating > 0 ? (
          <ProductRating rating={rating} reviewCount={product.reviewCount} />
        ) : null}

        <ProductPrice
          price={product.basePrice}
          compareAtPrice={product.compareAtPrice}
          discountPercent={discount}
        />

        <ProductDispatch
          eta={dispatchEta}
          freeDelivery={product.freeDelivery !== false && product.inStock !== false}
        />
      </div>

      <ProductCardActions
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        adding={isAdding}
        disabled={product.inStock === false}
      />

      <ul className={styles.trust}>
        {TRUST_ITEMS.map((label) => (
          <li key={label} className={styles.trustItem}>
            <Check className={styles.trustCheck} aria-hidden />
            {label}
          </li>
        ))}
      </ul>
    </motion.article>
  );
}
