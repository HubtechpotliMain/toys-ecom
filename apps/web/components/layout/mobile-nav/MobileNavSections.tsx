'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Brand, CategoryNode } from '@/lib/api-types';
import { cn } from '@/lib/utils';

/**
 * The drawer's real navigation: the same categories the homepage shows, then
 * brands.
 *
 * This replaced a "Station Directory" of invented platforms (Little Explorers,
 * Creative Builders, Collectors Club, Speed Garage) plus a "Gift Station"
 * block. Those were editorial groupings that exist nowhere else in the site —
 * they didn't match the header, the category pages or the URLs a shopper had
 * just been browsing, so opening the menu dropped them into a taxonomy they had
 * never seen. The menu now mirrors the live catalogue, which is what a mobile
 * shopper is actually looking for.
 */

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
      {children}
    </h3>
  );
}

function CategoryRow({
  category,
  onNavigate,
}: {
  category: CategoryNode;
  onNavigate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const href = `/categories/${category.slug}`;
  const subs = category.subcategories ?? [];

  return (
    <li className="border-b border-border/25 last:border-b-0">
      <div className="flex items-stretch">
        <Link
          href={href}
          onClick={onNavigate}
          className="min-h-12 flex-1 py-3 pl-1 pr-2 text-[15px] font-medium text-surface-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
        >
          {category.name}
        </Link>
        {subs.length > 0 ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={`${open ? 'Hide' : 'Show'} ${category.name} subcategories`}
            className="grid w-11 shrink-0 place-items-center text-surface-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
          >
            <ChevronDown
              className={cn('h-4 w-4 transition-transform duration-200', open && 'rotate-180')}
              aria-hidden
            />
          </button>
        ) : (
          <span className="grid w-11 shrink-0 place-items-center text-surface-ink-muted/60" aria-hidden>
            <ChevronRight className="h-4 w-4" />
          </span>
        )}
      </div>

      {open && subs.length > 0 ? (
        <ul className="pb-2 pl-3">
          {subs.map((sub) => (
            <li key={sub.id}>
              <Link
                href={`${href}?subcategory=${encodeURIComponent(sub.slug)}`}
                onClick={onNavigate}
                className="flex min-h-11 items-center rounded-friendly px-2 text-sm text-surface-ink-muted transition-colors hover:bg-surface-mist hover:text-surface-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
              >
                {sub.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function MobileNavSections({
  categories,
  brands,
  onNavigate,
}: {
  categories: CategoryNode[];
  brands: Brand[];
  onNavigate: () => void;
}) {
  return (
    <>
      {categories.length > 0 ? (
        <section className="px-4 py-4" aria-label="Shop by category">
          <SectionHeading>Shop by Category</SectionHeading>
          <ul className="mt-1">
            {categories.map((category) => (
              <CategoryRow key={category.id} category={category} onNavigate={onNavigate} />
            ))}
          </ul>
          <Link
            href="/categories"
            onClick={onNavigate}
            className="mt-2 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-joy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
          >
            View all categories →
          </Link>
        </section>
      ) : null}

      {brands.length > 0 ? (
        <section className="border-t border-border/30 px-4 py-4" aria-label="Shop by brand">
          <SectionHeading>Brands</SectionHeading>
          {/* Two columns: brand names are short, and a single column of 16 rows
              buried Recently Viewed far below the fold. */}
          <ul className="mt-2 grid grid-cols-2 gap-x-3">
            {brands.slice(0, 12).map((brand) => (
              <li key={brand.id}>
                <Link
                  href={`/brands/${brand.slug}`}
                  onClick={onNavigate}
                  className="flex min-h-11 items-center truncate rounded-friendly px-1 text-sm text-surface-ink transition-colors hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
                >
                  {brand.name}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/brands"
            onClick={onNavigate}
            className="mt-1 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-joy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
          >
            View all brands →
          </Link>
        </section>
      ) : null}
    </>
  );
}
