import styles from './auth-background.module.css';

/**
 * Full-bleed brand artwork behind the auth card.
 *
 * A <picture> rather than next/image or a pair of CSS-hidden <img>s, because
 * this needs genuine art direction: the desktop plate is 16:9 with its toys in
 * the lower corners, the mobile plate is 9:16 with a different composition, and
 * they are not crops of one another. <picture> is also the only option here
 * that guarantees exactly ONE download — `hidden md:block` on two <img>s does
 * not stop the preload scanner fetching both, and next/image has no
 * art-direction story.
 *
 * The source PNGs the brand supplied are ~1.24 MB each. They are checked in
 * under public/Login/ as the originals; what actually ships is the AVIF/WebP
 * pair generated from them (~28 KB / ~39 KB — a 98% reduction), so a phone on
 * a slow connection isn't downloading a megabyte of decoration before it can
 * sign in.
 *
 * `fetchPriority="high"` + eager decoding: this is the LCP element on the auth
 * route, so it must not be lazily discovered.
 */
export function AuthBackground() {
  return (
    <div className={styles.root} aria-hidden>
      <picture>
        <source
          type="image/avif"
          media="(min-width: 768px)"
          srcSet="/login/login-desktop.avif"
        />
        <source
          type="image/webp"
          media="(min-width: 768px)"
          srcSet="/login/login-desktop.webp"
        />
        <source type="image/avif" srcSet="/login/login-mobile.avif" />
        <source type="image/webp" srcSet="/login/login-mobile.webp" />
        <img
          src="/login/login-mobile.webp"
          alt=""
          className={styles.art}
          fetchPriority="high"
          decoding="async"
        />
      </picture>

      {/* Soft scrim: the artwork's centre is deliberately empty, but the card
          still has to hold contrast at every viewport size where the toys drift
          inward. Kept very light so the illustration stays the hero. */}
      <div className={styles.scrim} />
    </div>
  );
}
