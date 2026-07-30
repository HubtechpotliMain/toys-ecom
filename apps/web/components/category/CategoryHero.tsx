import Image from 'next/image';
import Link from 'next/link';

import styles from './category-hero.module.css';

export interface CategoryHeroSubcategory {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

interface CategoryHeroProps {
  name: string;
  description?: string | null;
  productCount: number;
  imageUrl?: string | null;
  subcategories?: CategoryHeroSubcategory[];
  categorySlug: string;
}

export function CategoryHero({
  name,
  description,
  productCount,
  imageUrl,
  subcategories = [],
}: CategoryHeroProps) {
  const countLabel = `${productCount.toLocaleString('en-IN')} ${productCount === 1 ? 'Product' : 'Products'}`;

  return (
    <header className={styles.hero}>
      {imageUrl ? (
        <div className={styles.accent} aria-hidden>
          <Image src={imageUrl} alt="" fill className={styles.accentImage} unoptimized />
        </div>
      ) : null}

      <div className={styles.row}>
        <div className={styles.copy}>
          <h1 className={styles.title}>{name}</h1>
          <p className={styles.count}>{countLabel}</p>
          {description ? <p className={styles.subtitle}>{description}</p> : null}
        </div>
      </div>

      {subcategories.length > 0 ? (
        <nav className={styles.chips} aria-label="Subcategories">
          {subcategories.map((sub) => (
            <Link key={sub.id} href={`/categories/${sub.slug}`} className={styles.chip}>
              {sub.name}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
