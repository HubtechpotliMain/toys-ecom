'use client';

import { useEffect, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronRight, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMediaQuery } from '@/hooks/use-media-query';
import type { CategoryNode } from '@/lib/api-types';

type DesktopMenus = ComponentType<{ categories: CategoryNode[] }>;

/**
 * The site's ONE category navigation.
 *
 * Rendered on the server so both the desktop bar and the mobile chip strip
 * are in the initial HTML, with stable heights (h-11 / py-1.5 + h-10), and
 * appear at the same instant as the rest of the page. Previously the whole
 * component was `dynamic(..., { ssr: false })`: nothing painted until the
 * client bundle *and* the 900-line mega-menu module (plus framer-motion) had
 * downloaded — on a phone the chips arrived seconds after the server-rendered
 * "Shop by Category" grid below them, and on desktop the yellow bar popped in
 * late, shifting the page.
 *
 * Desktop interactivity (All-Categories panel, hover mega menus) is the only
 * part that is heavy, so it is imported on demand once the viewport is `lg`
 * or wider. Until it lands — and on every phone, forever — each category is a
 * plain link with the exact same box, so the swap does not move a pixel.
 *
 * Responsive by CSS on the same DOM subtree, not two copies of the data:
 *   ≥lg  yellow brand bar with All-Categories + hoverable category menus
 *   <lg  quiet white strip of horizontally scrollable category chips
 */
export function CategoryNavigation({ categories = [], showOnMobile = true }: { categories?: CategoryNode[]; showOnMobile?: boolean }) {
  const pathname = usePathname();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [Menus, setMenus] = useState<DesktopMenus | null>(null);

  useEffect(() => {
    if (!isDesktop || Menus) return;
    let cancelled = false;
    import('@/components/layout/mega-menu/DesktopCategoryMenus').then((m) => {
      if (!cancelled) setMenus(() => m.DesktopCategoryMenus);
    });
    return () => {
      cancelled = true;
    };
  }, [isDesktop, Menus]);

  if (categories.length === 0) return null;

  return (
    <nav aria-label="Shop by category">
      {/* ── Desktop ─────────────────────────────────────────────── */}
      <div className="hidden border-t border-[#e6d200]/40 bg-[#FFEA00] lg:block">
        <div className="mx-auto flex h-11 w-full max-w-[1800px] min-w-0 items-stretch px-3 lg:px-6">
          <div className="mp-scroll-hidden min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
            <div className="flex h-full min-w-max flex-nowrap items-stretch">
              {Menus ? (
                <Menus categories={categories} />
              ) : (
                <DesktopLinks categories={categories} pathname={pathname} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Mobile / tablet ─────────────────────────────────────── */}
      {showOnMobile && (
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
                      'inline-flex h-10 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors',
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
      )}
    </nav>
  );
}

/**
 * Non-interactive twin of DesktopCategoryMenus: same classes, same boxes,
 * plain links. Server-rendered, and the permanent state on any device that
 * never reaches the `lg` breakpoint.
 */
function DesktopLinks({ categories, pathname }: { categories: CategoryNode[]; pathname: string }) {
  return (
    <>
      <div className="flex shrink-0 items-center">
        <Link
          href="/categories"
          className="flex h-full items-center gap-2 whitespace-nowrap border-r border-[#111827]/15 px-4 pr-4 text-sm font-bold uppercase tracking-wide text-[#111827] transition-colors hover:bg-white/60"
        >
          <LayoutGrid className="h-4 w-4" aria-hidden />
          All Categories
          <ChevronRight className="h-3 w-3" aria-hidden />
        </Link>
      </div>
      <div className="flex shrink-0 items-center px-1">
        <span className="h-4 w-px bg-[#111827]/15" aria-hidden />
      </div>
      <div className="flex shrink-0 flex-nowrap items-center">
        {categories.map((category) => {
          const href = `/categories/${category.slug}`;
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const hasColumns = (category.subcategories?.length ?? 0) > 0;
          return (
            <Link
              key={category.id}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex h-11 shrink-0 items-center whitespace-nowrap border-b-2 border-transparent px-3 text-[13px] font-bold tracking-[0.02em] text-[#111827] transition-colors duration-150',
                hasColumns && 'gap-1.5',
                'hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-spark-500)]',
                active && 'bg-white/90 text-[#111827]',
                category.isFeatured && 'font-extrabold text-[#111827]',
              )}
            >
              <span>{category.name}</span>
              {hasColumns ? <ChevronDown className="h-3.5 w-3.5" aria-hidden /> : null}
            </Link>
          );
        })}
      </div>
    </>
  );
}
