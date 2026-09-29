import type { ReactNode } from 'react';
import { Breadcrumb, type BreadcrumbItem } from '@/components/collections/Breadcrumb';
import { CollectionHero } from '@/components/collections/CollectionHero';
import type { CollectionLandingContent } from '@/components/collections/collection-landing-data';
import { cn } from '@/lib/utils';

interface CollectionLayoutProps {
  content: CollectionLandingContent;
  /** Best genuine saving among the products shown; see CollectionHero. */
  maxDiscountPercent?: number | null;
  breadcrumbItems?: BreadcrumbItem[];
  /** Merchandising region rendered above the product grid, when there is one. */
  featured?: ReactNode;
  /** Sort / filter controls, when the page has any. */
  toolbar?: ReactNode;
  /** The product grid. */
  children?: ReactNode;
  className?: string;
}

function defaultBreadcrumbs(content: CollectionLandingContent): BreadcrumbItem[] {
  return [
    { label: 'Home', href: '/' },
    { label: 'Collections', href: '/collections' },
    { label: content.title },
  ];
}

/**
 * Collection landing shell: breadcrumb → hero → [featured] → [toolbar] → grid.
 *
 * The `featured` and `toolbar` regions used to be unconditional dashed
 * placeholders — four aspect-square boxes plus a "Featured products arriving on
 * this platform soon" line — reserved for merchandising work that never
 * shipped. They rendered on every collection, including ones with a full
 * product grid, so /collections/best-sellers opened on ~500px of empty dashed
 * boxes and the real products sat below the fold. A region with no content now
 * renders nothing at all; a caller that has real featured content or real
 * controls passes them in.
 */
export function CollectionLayout({
  content,
  maxDiscountPercent,
  breadcrumbItems,
  featured,
  toolbar,
  children,
  className,
}: CollectionLayoutProps) {
  const crumbs = breadcrumbItems ?? defaultBreadcrumbs(content);

  return (
    <div className={cn('container mx-auto px-4 py-8 sm:py-10 md:py-12', className)}>
      <Breadcrumb items={crumbs} className="mb-6 md:mb-8" />
      <CollectionHero content={content} maxDiscountPercent={maxDiscountPercent} />

      {featured ? (
        <section
          aria-labelledby="collection-featured-heading"
          className="mt-10 space-y-4 md:mt-12"
          data-collection-slot="featured"
        >
          <h2
            id="collection-featured-heading"
            className="font-display text-xl font-bold tracking-tight text-surface-ink"
          >
            Featured in this collection
          </h2>
          {featured}
        </section>
      ) : null}

      {toolbar ? (
        <section
          aria-label="Filters and sorting"
          // `border-b` only: the hero already draws a rule directly above, and
          // `border-y` stacked a second one a few pixels below it, which read
          // as an empty band on a phone.
          className="mt-5 flex flex-col gap-3 border-b border-border/40 pb-4 sm:flex-row sm:items-center sm:justify-between md:mt-6"
          data-collection-slot="toolbar"
        >
          {toolbar}
        </section>
      ) : null}

      <section
        aria-labelledby="collection-products-heading"
        className="mt-8 md:mt-10"
        data-collection-slot="grid"
      >
        <h2 id="collection-products-heading" className="sr-only">
          Products
        </h2>
        {children}
      </section>
    </div>
  );
}
