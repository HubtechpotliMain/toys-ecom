'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AllCategoriesMegaMenu } from '@/components/layout/mega-menu/AllCategoriesMegaMenu';
import { CategoryMegaMenu } from '@/components/layout/mega-menu/CategoryMegaMenu';
import { cn } from '@/lib/utils';
import type { CategoryNode } from '@/lib/api-types';

/**
 * The site's ONE category navigation.
 *
 * Previously this bar existed as `DiscoveryNav`, and the *same React element*
 * (`<ServerDiscoveryNav />`) was threaded through `Header` into BOTH
 * `HeaderDesktop` and `HeaderMobile`.  `HeaderMobile` rendered it with no
 * breakpoint gate, so on desktop the bar painted twice — once inside the
 * sticky desktop header and once again below the promo strip — and the
 * category-navigation API call ran twice per render.
 *
 * Now there is a single instance, rendered once by `Header` inside the one
 * sticky chrome group, taking plain serialisable data (never a rendered
 * node) so the fetch happens exactly once, server-side, in `SiteChrome`.
 *
 * Responsive by CSS on the same DOM subtree — not by rendering two copies:
 *   ≥lg  yellow brand bar with All-Categories mega menu + hoverable category
 *        mega menus (unchanged behaviour).
 *   <lg  quiet white strip of horizontally scrollable category chips, so the
 *        mobile viewport isn't two stacked blocks of yellow.
 */
export function CategoryNavigation({ categories = [] }: { categories?: CategoryNode[] }) {
  const pathname = usePathname();

  if (categories.length === 0) return null;

  return (
    <nav aria-label="Shop by category">
      {/* ── Desktop ─────────────────────────────────────────────── */}
      <div className="hidden border-t border-[#e6d200]/40 bg-[#FFEA00] lg:block">
        <div className="mx-auto flex h-11 w-full max-w-[1800px] min-w-0 items-stretch px-3 lg:px-6">
          <div className="mp-scroll-hidden min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
            <div className="flex h-full min-w-max flex-nowrap items-stretch">
              <div className="flex shrink-0 items-center">
                <AllCategoriesMegaMenu categories={categories} />
              </div>
              <div className="flex shrink-0 items-center px-1">
                <span className="h-4 w-px bg-[#111827]/15" aria-hidden />
              </div>
              <div className="flex shrink-0 flex-nowrap items-center">
                {categories.map((category) => (
                  <CategoryMegaMenu key={category.id} item={category} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Mobile / tablet ─────────────────────────────────────── */}
      <div className="border-b border-mp-border bg-white lg:hidden">
        <ul className="mp-scroll-hidden flex items-stretch gap-1 overflow-x-auto overflow-y-hidden px-3 py-1.5">
          {categories.map((category) => {
            const href = `/categories/${category.slug}`;
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={category.id} className="shrink-0">
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-10 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors lg:h-9',
                    active
                      ? 'border-surface-ink bg-surface-ink text-white'
                      : 'border-surface-ink/12 bg-white text-surface-ink',
                  )}
                >
                  {category.name}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
