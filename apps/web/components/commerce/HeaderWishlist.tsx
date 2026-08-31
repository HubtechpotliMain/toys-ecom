'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { WishlistBadge } from '@/components/commerce/WishlistBadge';
import { useWishlist } from '@/hooks/use-wishlist';
import { tapMotion, headerMotion, headerEaseOut } from '@/lib/header-motion';
import { cn } from '@/lib/utils';

interface HeaderWishlistProps {
  className?: string;
}

export function HeaderWishlist({ className }: HeaderWishlistProps) {
  const { count } = useWishlist();
  const reducedMotion = useReducedMotion();
  const prevCount = useRef(count);
  const [pulse, setPulse] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => { setHasMounted(true); }, []);

  useEffect(() => {
    if (count > prevCount.current) {
      setPulse(true);
      const t = setTimeout(() => setPulse(false), headerMotion.delight * 1000);
      prevCount.current = count;
      return () => clearTimeout(t);
    }
    prevCount.current = count;
  }, [count]);

  // During SSR and initial hydration, render empty state to match server output.
  const hasItems = hasMounted && count > 0;

  return (
    <Link
      href="/wishlist"
      className={cn(
        'relative flex h-11 w-11 items-center justify-center rounded-full',
        'text-surface-ink-muted transition-[color,transform] duration-swift ease-delight',
        'hover:-translate-y-0.5 hover:scale-[1.04] hover:text-joy-600',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
        className,
      )}
      aria-label={`Wishlist${hasItems ? `, ${count} items` : ''}`}
    >
      <motion.span
        animate={
          pulse && !reducedMotion
            ? { scale: [1, 1.08, 1] }
            : { scale: 1 }
        }
        transition={{ duration: headerMotion.delight, ease: headerEaseOut }}
        className="flex items-center justify-center"
      >
        <Heart
          className={cn('h-6 w-6 transition-colors duration-swift', hasItems && 'fill-joy-500 text-joy-600')}
          strokeWidth={1.75}
        />
      </motion.span>
      <WishlistBadge visible={hasItems} />
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {hasItems ? `${count} items in wishlist` : 'Wishlist empty'}
      </span>
    </Link>
  );
}
