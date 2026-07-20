'use client';

import { useCallback, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';

import { cn } from '@/lib/utils';

import { sbcCardVariants, sbcReducedVariants } from './sbc-animations';
import styles from './category-destination-card.module.css';
import type { HomepageCategoryItem } from './types';

interface CategoryDestinationCardProps {
  category: HomepageCategoryItem;
  priority?: boolean;
}

const MAX_TILT = 2; // degrees — Apple-style subtle parallax

/**
 * Premium gallery card — image-hero layout with Framer entrance,
 * Apple-style mouse-parallax tilt, and CSS hover animations.
 * All functional logic (slug, productCount, priority) unchanged.
 */
export function CategoryDestinationCard({
  category,
  priority = false,
}: CategoryDestinationCardProps) {
  const href = `/categories/${category.slug}`;
  const showCount = category.productCount > 0;
  const countLabel =
    category.productCount === 1
      ? '1 Product'
      : `${category.productCount} Products`;

  const shouldReduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLAnchorElement>(null);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (shouldReduceMotion || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const rx = ((e.clientY - cy) / (rect.height / 2)) * -MAX_TILT;
      const ry = ((e.clientX - cx) / (rect.width / 2)) * MAX_TILT;
      cardRef.current.style.setProperty('--rx', `${rx}deg`);
      cardRef.current.style.setProperty('--ry', `${ry}deg`);
    },
    [shouldReduceMotion],
  );

  const handleMouseLeave = useCallback(() => {
    if (!cardRef.current) return;
    cardRef.current.style.removeProperty('--rx');
    cardRef.current.style.removeProperty('--ry');
  }, []);

  const cardMotion = shouldReduceMotion ? sbcReducedVariants : sbcCardVariants;

  return (
    <motion.div variants={cardMotion} className="h-full">
      <Link
        ref={cardRef}
        href={href}
        aria-label={`${category.name}${showCount ? ` — ${countLabel}` : ''}`}
        className={cn(
          styles.card,
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        )}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {/* ── Image hero ── */}
        <div className={styles.imageWrap}>
          {category.image ? (
            <Image
              src={category.image}
              alt={category.name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
              className={styles.image}
              loading={priority ? 'eager' : 'lazy'}
              priority={priority}
              placeholder="blur"
              blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMSIgaGVpZ2h0PSIxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNmM2Y0ZjYiLz48L3N2Zz4="
            />
          ) : (
            <div className={styles.imagePlaceholder} aria-hidden />
          )}
        </div>

        {/* ── Text ── */}
        <div className={styles.body}>
          <h3 className={styles.title}>{category.name}</h3>
          {showCount ? (
            <p className={styles.count}>{countLabel}</p>
          ) : null}
        </div>
      </Link>
    </motion.div>
  );
}
