import Image from 'next/image';
import Link from 'next/link';

import { formatCategoryLabel } from './CategoryDestinationCard';
import styles from './category-circle-row.module.css';
import type { HomepageCategoryItem } from './types';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface CategoryCircleRowProps {
  categories: HomepageCategoryItem[];
}

/**
 * Compact circular category navigation: one row on wide screens, two rows of
 * five below that. Each item is one link (photo + name). Data, order, names
 * and slugs come straight from the existing homepage category payload.
 */
export function CategoryCircleRow({ categories }: CategoryCircleRowProps) {
  return (
    <ul
      role="list"
      className={styles.row}
      style={{ '--cat-count': categories.length } as React.CSSProperties}
    >
      {categories.map((category) => {
        const label = formatCategoryLabel(category.name);
        return (
          <li key={category.id} className={styles.item}>
            <Link href={`/categories/${category.slug}`} className={styles.link}>
              <span className={styles.circle}>
                {category.image ? (
                  <Image
                    src={category.image}
                    alt=""
                    fill
                    // Sized for ~2.5x the CSS box so 1x screens get a sharp 256px
                    // rendition and retina/phones get 384-640px, never a 96-128px
                    // upscale. Quality 90 avoids the visible AVIF/WebP softness at q75.
                    sizes="(max-width: 640px) 180px, (max-width: 1100px) 220px, 256px"
                    quality={90}
                    className={styles.image}
                    loading="lazy"
                    unoptimized={!isOptimizableImageHost(category.image)}
                  />
                ) : null}
              </span>
              <span className={styles.label}>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
