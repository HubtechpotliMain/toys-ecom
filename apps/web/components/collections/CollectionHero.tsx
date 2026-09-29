import type { CollectionLandingContent } from '@/components/collections/collection-landing-data';
import { cn } from '@/lib/utils';

interface CollectionHeroProps {
  content: CollectionLandingContent;
  /**
   * Best genuine saving in this collection, as a whole percent.
   *
   * Computed from the products actually on the page (pricing.discountPercent,
   * which resolveVariantPricing produces) — never a marketing number typed into
   * a CMS field, so the banner cannot promise a discount no product offers.
   * Omitted when nothing is discounted.
   */
  maxDiscountPercent?: number | null;
  className?: string;
}

export function CollectionHero({ content, maxDiscountPercent, className }: CollectionHeroProps) {
  return (
    <header className={cn('border-b border-border/40 pb-8 md:pb-10', className)}>
      {maxDiscountPercent ? (
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-joy-100 px-4 py-1.5 text-sm font-bold text-joy-900">
          <span aria-hidden>🔥</span>
          Save up to {maxDiscountPercent}% today
        </p>
      ) : null}

      {content.platformNumber && (
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-surface-ink-muted">
          Platform {content.platformNumber}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1
          id="collection-heading"
          tabIndex={-1}
          className="font-display text-[clamp(1.75rem,4vw,2.5rem)] font-bold leading-[1.15] tracking-[-0.02em] text-surface-ink outline-none"
        >
          {content.title}
        </h1>
        {content.badge && (
          <span className="inline-flex items-center rounded-full border border-joy-200 bg-joy-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-joy-800">
            {content.badge}
          </span>
        )}
      </div>

      <p className="mt-4 max-w-2xl text-pretty text-body-lg leading-relaxed text-surface-ink-muted">
        {content.description}
      </p>

      {content.signal && (
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-joy-700/80">
          {content.signal}
        </p>
      )}
    </header>
  );
}
