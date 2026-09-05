'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { isHomePathname } from '@/lib/is-homepage';
import Link from 'next/link';
import { LayoutGrid, Baby, IndianRupee, Tag, Star, Zap } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { AGE_BANDS, PRICE_BANDS } from '@/lib/navigation';
import { catalogApi } from '@/lib/api';
import type { CategoryNode } from '@/lib/api-types';
import { MobileDiscoverySheet } from './MobileDiscoverySheet';

// Routed through the shared client rather than fetching the Railway origin
// directly. The direct call cost a mobile visitor a fresh DNS lookup, a TLS
// handshake and a CORS preflight to fetch sixteen brand names — while every
// other request in the app already goes through the same-origin proxy.
async function fetchBrands() {
  try {
    const res = await catalogApi.getBrands();
    return (res.data ?? []).slice(0, 16).map((b) => ({ name: b.name, slug: b.slug }));
  } catch {
    return [];
  }
}

// Same real, live source that drives the desktop header's category tabs and
// "All Categories" dropdown (ServerDiscoveryNav / AllCategoriesMegaMenu) —
// this component previously sourced from a hardcoded CATEGORY_NAV constant
// whose category names/hrefs didn't match the real taxonomy.
async function fetchCategoryNav(): Promise<CategoryNode[]> {
  try {
    const res = await catalogApi.getHeaderCategoryNavigation();
    return res.data?.enabled ? res.data.categories : [];
  } catch {
    return [];
  }
}

type SheetKey = 'categories' | 'age' | 'price' | 'brands' | null;

const TILES = [
  { key: 'categories' as SheetKey, label: 'All Categories', Icon: LayoutGrid, color: 'bg-white text-[#111827] border-white/80 shadow-sm' },
  { key: 'age' as SheetKey,        label: 'By Age',          Icon: Baby,       color: 'bg-white text-[#111827] border-white/80 shadow-sm' },
  { key: 'price' as SheetKey,      label: 'By Price',        Icon: IndianRupee,color: 'bg-white text-[#111827] border-white/80 shadow-sm' },
  { key: 'brands' as SheetKey,     label: 'Brands',          Icon: Tag,        color: 'bg-white text-[#111827] border-white/80 shadow-sm' },
  { key: null,                      label: 'Best Sellers',    Icon: Star,       color: 'bg-white text-[#111827] border-white/80 shadow-sm', href: '/collections/best-sellers' },
  { key: null,                      label: 'Offers 🔥',       Icon: Zap,        color: 'bg-[#111827] text-[#FFEA00] border-[#111827] shadow-sm', href: '/collections/offers' },
];

export function MobileDiscoveryGrid() {
  const pathname = usePathname();
  const [active, setActive] = useState<SheetKey>(null);

  // Hooks must be called unconditionally (Rules of Hooks) — keep them above
  // the early return. The `enabled` flag prevents actual fetches until the
  // sheet is opened, so there is no wasted network cost on inner pages.
  const { data: brands = [] } = useQuery({
    queryKey: ['nav', 'brands'],
    queryFn: fetchBrands,
    staleTime: 5 * 60 * 1000,
    enabled: isHomePathname(pathname) && active === 'brands',
  });

  const { data: categoryNav = [] } = useQuery({
    queryKey: ['nav', 'categories'],
    queryFn: fetchCategoryNav,
    staleTime: 5 * 60 * 1000,
    enabled: isHomePathname(pathname) && active === 'categories',
  });

  // Client-side guard — SiteChrome already gates this to homepage via server-
  // side x-pathname, but shared layouts can be preserved across client
  // navigations without re-running the server component.  usePathname() is
  // reactive to every Link click, so this is the authoritative runtime check.
  if (!isHomePathname(pathname)) return null;

  const close = () => setActive(null);

  return (
    <>
      <section
        aria-label="Quick shop discovery"
        className="lg:hidden border-b border-[#e6d200]/60 bg-[#FFEA00] px-3 py-2.5"
      >
        <div className="grid grid-cols-3 gap-1.5">
          {TILES.map((tile) => {
            const { Icon } = tile;
            const baseClass = `flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition-colors active:scale-95 ${tile.color}`;

            if (tile.href) {
              return (
                <Link key={tile.label} href={tile.href} className={baseClass}>
                  <Icon className="h-5 w-5" aria-hidden />
                  <span className="leading-tight">{tile.label}</span>
                </Link>
              );
            }

            return (
              <button
                key={tile.label}
                type="button"
                onClick={() => setActive(tile.key)}
                className={baseClass}
                aria-expanded={active === tile.key}
              >
                <Icon className="h-5 w-5" aria-hidden />
                <span className="leading-tight">{tile.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Categories sheet */}
      <MobileDiscoverySheet open={active === 'categories'} onClose={close} title="All Categories">
        {categoryNav.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-11 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {categoryNav.map((cat) => (
              <li key={cat.id}>
                <Link
                  href={`/categories/${cat.slug}`}
                  onClick={close}
                  className="flex items-center justify-between py-3 text-sm font-medium text-gray-800 hover:text-orange-600"
                >
                  <span>{cat.name}</span>
                  {cat.subcategories.length > 0 && (
                    <span className="truncate pl-3 text-xs text-gray-400">
                      {cat.subcategories.slice(0, 2).map((s) => s.name).join(', ')}
                      {cat.subcategories.length > 2 ? '…' : ''}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </MobileDiscoverySheet>

      {/* Age sheet */}
      <MobileDiscoverySheet open={active === 'age'} onClose={close} title="Shop by Age">
        <div className="grid grid-cols-2 gap-2">
          {AGE_BANDS.map((b) => (
            <Link
              key={b.href}
              href={b.href}
              onClick={close}
              className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-3 text-sm font-semibold text-blue-800 transition-colors hover:bg-blue-100 active:scale-95"
            >
              <span className="text-xl leading-none">{b.emoji}</span>
              <span>{b.label}</span>
            </Link>
          ))}
        </div>
      </MobileDiscoverySheet>

      {/* Price sheet */}
      <MobileDiscoverySheet open={active === 'price'} onClose={close} title="Shop by Budget">
        <div className="grid grid-cols-2 gap-2">
          {PRICE_BANDS.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              onClick={close}
              className="flex items-center justify-center rounded-xl border border-green-100 bg-green-50 px-3 py-3.5 text-sm font-bold text-green-800 transition-colors hover:bg-green-100 active:scale-95 text-center"
            >
              {p.label}
            </Link>
          ))}
        </div>
      </MobileDiscoverySheet>

      {/* Brands sheet */}
      <MobileDiscoverySheet open={active === 'brands'} onClose={close} title="Shop by Brand">
        {brands.length === 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-gray-100" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              {brands.map((b) => (
                <Link
                  key={b.slug}
                  href={`/brands/${b.slug}`}
                  onClick={close}
                  className="flex items-center justify-center rounded-xl border border-purple-100 bg-purple-50 px-3 py-3 text-sm font-semibold text-purple-800 transition-colors hover:bg-purple-100 active:scale-95 text-center"
                >
                  {b.name}
                </Link>
              ))}
            </div>
            <Link
              href="/brands"
              onClick={close}
              className="mt-4 block text-center text-sm font-bold text-orange-500 hover:underline"
            >
              View all brands →
            </Link>
          </>
        )}
      </MobileDiscoverySheet>
    </>
  );
}
