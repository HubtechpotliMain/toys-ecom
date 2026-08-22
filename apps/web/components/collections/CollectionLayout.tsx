import type { ReactNode } from 'react';
import { Breadcrumb, type BreadcrumbItem } from '@/components/collections/Breadcrumb';
import { CollectionHero } from '@/components/collections/CollectionHero';
import type { CollectionLandingContent } from '@/components/collections/collection-landing-data';
import { cn } from '@/lib/utils';

interface CollectionLayoutProps {
  content: CollectionLandingContent;
  breadcrumbItems?: BreadcrumbItem[];
  /** Featured / filters / sort / grid regions */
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
 * Reserved intro regions for upcoming merchandising work.
 * Layout-stable placeholders — no filtering or product logic.
 */
function CollectionIntroPlaceholders() {
  return (
    <div className="mt-10 space-y-10 md:mt-12 md:space-y-12">
      <section aria-labelledby="collection-featured-heading" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 id="collection-featured-heading" className="font-display text-xl font-bold tracking-tight text-surface-ink">
            Featured on this platform
          </h2>
        </div>
        <div
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
          data-collection-slot="featured"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="aspect-square rounded-friendly border border-dashed border-border/50 bg-surface-mist/40"
              aria-hidden
            />
          ))}
        </div>
        <p className="text-sm text-surface-ink-muted">Featured products arriving on this platform soon.</p>
      </section>

      <section
        aria-label="Filters and sorting"
        className="flex flex-col gap-4 border-y border-border/40 py-5 sm:flex-row sm:items-center sm:justify-between"
        data-collection-slot="toolbar"
      >
        <div className="h-10 w-full max-w-xs rounded-friendly border border-dashed border-border/50 bg-surface-mist/30" />
        <div className="h-10 w-40 rounded-friendly border border-dashed border-border/50 bg-surface-mist/30" />
      </section>
    </div>
  );
}

export function CollectionLayout({
  content,
  breadcrumbItems,
  children,
  className,
}: CollectionLayoutProps) {
  const crumbs = breadcrumbItems ?? defaultBreadcrumbs(content);

  return (
    <div className={cn('container mx-auto px-4 py-8 sm:py-10 md:py-12', className)}>
      <Breadcrumb items={crumbs} className="mb-6 md:mb-8" />
      <CollectionHero content={content} />
      <CollectionIntroPlaceholders />
      <section aria-labelledby="collection-products-heading" className="mt-10 md:mt-12" data-collection-slot="grid">
        <h2 id="collection-products-heading" className="sr-only">
          Products
        </h2>
        {children}
      </section>
    </div>
  );
}
