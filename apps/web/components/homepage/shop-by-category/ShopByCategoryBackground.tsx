import {
  SBC_BACKGROUND_MOBILE_SIZE,
  SBC_BACKGROUND_PATHS,
} from './background.constants';
import styles from './shop-by-category-background.module.css';

/**
 * Decorative station backdrop for Shop by Category.
 *
 * Art-directed via `<picture>` so desktop never loads on mobile (and vice versa).
 * Lazy-loaded — this section sits below Hero + Choose Your Journey.
 * CSS cover only — no JS motion on the background.
 */
export function ShopByCategoryBackground() {
  return (
    <div className={styles.frame} aria-hidden>
      <picture className="absolute inset-0 block h-full w-full">
        <source
          media="(min-width: 1024px)"
          type="image/webp"
          srcSet={SBC_BACKGROUND_PATHS.desktop.webp}
        />
        <source
          media="(min-width: 1024px)"
          type="image/png"
          srcSet={SBC_BACKGROUND_PATHS.desktop.png}
        />
        <source
          media="(max-width: 1023px)"
          type="image/webp"
          srcSet={SBC_BACKGROUND_PATHS.mobile.webp}
        />
        <img
          src={SBC_BACKGROUND_PATHS.mobile.png}
          alt=""
          width={SBC_BACKGROUND_MOBILE_SIZE.width}
          height={SBC_BACKGROUND_MOBILE_SIZE.height}
          sizes="100vw"
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          className={styles.image}
        />
      </picture>

      <div className={styles.atmosphere} />
      <div className={styles.overlay} />
      <div className={styles.topBlend} />
      <div className={styles.bottomBlend} />
    </div>
  );
}
