'use client';

import { motion, useReducedMotion } from 'framer-motion';

import { MOBILE_MAX_VISIBLE } from './constants';
import { CategoryDestinationCard } from './CategoryDestinationCard';
import {
  sbcSectionVariants,
  sbcHeadingVariants,
  sbcSubtitleVariants,
  sbcGridVariants,
  sbcReducedVariants,
} from './sbc-animations';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  subtitle?: string;
  /** Kept for API compatibility — presentation layout is fixed at 2 / 3 / 5 */
  mobileColumns: number;
  tabletColumns: number;
  desktopColumns: number;
}

/**
 * Client component: handles Framer Motion stagger entrance.
 * Grid is fixed at 2 / 3 / 5 for the premium gallery layout.
 */
export function ShopByCategoryGrid({
  categories,
  heading,
  subtitle,
  mobileColumns: _m,
  tabletColumns: _t,
  desktopColumns: _d,
}: ShopByCategoryGridProps) {
  const shouldReduceMotion = useReducedMotion();
  const headingMotion = shouldReduceMotion ? sbcReducedVariants : sbcHeadingVariants;
  const subtitleMotion = shouldReduceMotion ? sbcReducedVariants : sbcSubtitleVariants;

  return (
    <motion.div
      variants={sbcSectionVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
    >
      {/* ── Section header ── */}
      <div className="mb-12 lg:mb-14">
        <motion.h2
          id="shop-by-category-heading"
          variants={headingMotion}
          className="font-display text-[clamp(1.75rem,4vw,2.75rem)] font-extrabold leading-tight tracking-[-0.03em] text-[#1f2937]"
        >
          {heading}
        </motion.h2>
        {subtitle ? (
          <motion.p
            variants={subtitleMotion}
            className="mt-4 max-w-[650px] text-[1rem] leading-relaxed text-[#6b7280] lg:text-[1.0625rem]"
          >
            {subtitle}
          </motion.p>
        ) : null}
      </div>

      {/* ── Category gallery grid ── */}
      <motion.ul
        role="list"
        variants={sbcGridVariants}
        className="grid list-none grid-cols-2 gap-6 p-0 sm:gap-8 md:grid-cols-3 lg:grid-cols-5
                   max-lg:[&>li:nth-child(n+10)]:hidden"
      >
        {categories.map((category, index) => (
          <li key={category.id} className="h-full">
            <CategoryDestinationCard
              category={category}
              priority={index < Math.min(5, MOBILE_MAX_VISIBLE)}
            />
          </li>
        ))}
      </motion.ul>
    </motion.div>
  );
}
