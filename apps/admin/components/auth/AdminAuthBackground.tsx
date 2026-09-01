/**
 * Brand artwork behind the admin sign-in card — the same plates the storefront
 * uses, so the two sign-in screens read as one product.
 *
 * A <picture> rather than next/image or two CSS-hidden <img>s, because this is
 * real art direction: the desktop plate is 16:9 with its toys in the lower
 * corners and the mobile plate is 9:16 with a different composition — they are
 * not crops of one another. <picture> is also the only option that guarantees
 * exactly ONE download; `hidden md:block` on two <img>s does not stop the
 * preload scanner fetching both.
 *
 * The supplied PNGs are ~1.24 MB each; what ships is the AVIF/WebP pair built
 * from them (~28 KB / ~39 KB).
 */
export function AdminAuthBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#f6ead2]"
    >
      <picture>
        <source type="image/avif" media="(min-width: 768px)" srcSet="/login/login-desktop.avif" />
        <source type="image/webp" media="(min-width: 768px)" srcSet="/login/login-desktop.webp" />
        <source type="image/avif" srcSet="/login/login-mobile.avif" />
        <source type="image/webp" srcSet="/login/login-mobile.webp" />
        <img
          src="/login/login-mobile.webp"
          alt=""
          className="block h-full w-full object-cover object-bottom"
          fetchPriority="high"
          decoding="async"
        />
      </picture>

      {/* The plate's centre is deliberately empty, but the card still needs to
          hold contrast wherever the toys drift inward. Kept light. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 62% 48% at 50% 46%, rgba(255,253,247,0.88) 0%, rgba(255,253,247,0.55) 45%, rgba(255,253,247,0) 78%)',
        }}
      />
    </div>
  );
}
