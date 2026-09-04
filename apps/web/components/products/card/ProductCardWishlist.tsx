'use client';

import { CardIcon } from './StarSprite';
import { motion } from 'framer-motion';
import { wishlistHeart } from '@repo/ui/motion';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductCardWishlistProps {
  active: boolean;
  onToggle: () => void;
  className?: string;
}

export function ProductCardWishlist({ active, onToggle, className }: ProductCardWishlistProps) {
  return (
    <motion.button
      type="button"
      whileTap={wishlistHeart.tap}
      transition={wishlistHeart.transition}
      className={cn(styles.wishlist, active && styles.wishlistActive, className)}
      aria-label={active ? 'Remove from wishlist' : 'Add to wishlist'}
      aria-pressed={active}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
    >
      <CardIcon name="heart" className={cn(styles.wishlistIcon, active && styles.wishlistIconFilled)} />
    </motion.button>
  );
}
