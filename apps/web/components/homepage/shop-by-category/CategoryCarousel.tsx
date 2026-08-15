'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './shop-by-category.module.css';

interface CategoryCarouselProps {
  children: React.ReactNode;
  mobileColumns: number;
  tabletColumns: number;
  desktopColumns: number;
}

/**
 * Horizontal scroll-snap carousel for category cards.
 * Column counts (and therefore how many are visible per "page") are driven
 * entirely by admin-configured values via CSS custom properties — mobile
 * shows a deliberate 2-row grid, tablet/desktop a single scrollable row with
 * Prev/Next controls. Only this inner list scrolls horizontally; the page
 * itself never does.
 */
export function CategoryCarousel({
  children,
  mobileColumns,
  tabletColumns,
  desktopColumns,
}: CategoryCarouselProps) {
  const scrollerRef = useRef<HTMLUListElement>(null);

  function scrollByPage(direction: 1 | -1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth, behavior: 'smooth' });
  }

  return (
    <div className={styles.carousel}>
      <ul
        ref={scrollerRef}
        role="list"
        className={styles.grid}
        style={
          {
            '--sbc-mobile-cols': mobileColumns,
            '--sbc-tablet-cols': tabletColumns,
            '--sbc-desktop-cols': desktopColumns,
          } as React.CSSProperties
        }
      >
        {children}
      </ul>

      <button
        type="button"
        aria-label="Show previous categories"
        className={`${styles.navButton} ${styles.navButtonPrev}`}
        onClick={() => scrollByPage(-1)}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </button>
      <button
        type="button"
        aria-label="Show more categories"
        className={`${styles.navButton} ${styles.navButtonNext}`}
        onClick={() => scrollByPage(1)}
      >
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
