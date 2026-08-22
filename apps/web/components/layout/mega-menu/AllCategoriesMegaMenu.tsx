'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { LayoutGrid, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { AGE_BANDS, PRICE_BANDS, TRENDING_NAV } from '@/lib/navigation';
import type { CategoryNode } from '@/lib/api-types';

const catalogApiBase = () =>
  (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1').replace(/\/v1$/, '/v1');

async function fetchBrands() {
  const res = await fetch(`${catalogApiBase()}/brands?limit=12`, { next: { revalidate: 300 } });
  if (!res.ok) return [];
  const json = (await res.json()) as { data?: { name: string; slug: string }[] };
  return json.data ?? [];
}

// ─── Right panel — fixed: Age / Price / Trending / Brands ────────────────────

function RightPanel() {
  const { data: brands = [] } = useQuery({
    queryKey: ['nav', 'brands'],
    queryFn: fetchBrands,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="flex min-w-0 flex-wrap gap-6 border-l border-gray-100 pl-6">
      {/* Shop by Age */}
      <div className="min-w-[130px]">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-gray-400">
          Shop by Age
        </p>
        <ul className="space-y-2">
          {AGE_BANDS.map((b) => (
            <li key={b.href}>
              <Link
                href={b.href}
                className="flex items-center gap-1.5 text-sm text-gray-700 transition-colors hover:text-orange-500"
              >
                <span className="text-base leading-none">{b.emoji}</span>
                {b.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {/* Shop by Price */}
      <div className="min-w-[130px]">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-gray-400">
          Shop by Price
        </p>
        <ul className="space-y-2">
          {PRICE_BANDS.map((p) => (
            <li key={p.href}>
              <Link
                href={p.href}
                className="text-sm text-gray-700 transition-colors hover:text-orange-500"
              >
                {p.label}
              </Link>
            </li>
          ))}
        </ul>

        <p className="mb-3 mt-6 text-[11px] font-bold uppercase tracking-widest text-gray-400">
          Trending
        </p>
        <ul className="space-y-2">
          {TRENDING_NAV.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                className="text-sm text-gray-700 transition-colors hover:text-orange-500"
              >
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {/* Shop by Brands */}
      {brands.length > 0 && (
        <div className="min-w-[130px]">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-gray-400">
            Shop by Brand
          </p>
          <ul className="space-y-2">
            {brands.slice(0, 10).map((b) => (
              <li key={b.slug}>
                <Link
                  href={`/brands/${b.slug}`}
                  className="text-sm text-gray-700 transition-colors hover:text-orange-500"
                >
                  {b.name}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/brands"
                className="mt-1 inline-block text-xs font-semibold text-orange-500 hover:underline"
              >
                View all brands →
              </Link>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface AllCategoriesMegaMenuProps {
  /**
   * Real, live categories (with nested real subcategories) — the same data
   * ServerDiscoveryNav fetches from /homepage/header-category-navigation to
   * drive the horizontal category tabs, threaded down through DiscoveryNav.
   * This used to independently source from a hardcoded CATEGORY_NAV constant
   * in lib/navigation.ts whose category labels/hrefs (e.g. "Baby Toys",
   * "Dolls") didn't match the real taxonomy, and every subcategory link in
   * a column pointed at the same href regardless of which one was clicked.
   * Reusing this prop keeps the dropdown and the tabs permanently in sync
   * with zero invented data and no extra API call.
   */
  categories: CategoryNode[];
}

export function AllCategoriesMegaMenu({ categories }: AllCategoriesMegaMenuProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [panelPosition, setPanelPosition] = useState<{ left: number; top: number; width: number } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Clamp in case the category list shrinks (e.g. admin disables one) while
  // a later index was active.
  const safeIdx = Math.min(activeIdx, Math.max(0, categories.length - 1));
  const activeItem = categories[safeIdx];

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 180);
  };

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setPanelPosition(null);
      return;
    }

    const updatePanelPosition = () => {
      const anchor = containerRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const width = Math.min(900, window.innerWidth - 32);
      setPanelPosition({
        left: Math.min(anchor.left, window.innerWidth - width - 16),
        top: anchor.bottom,
        width,
      });
    };

    updatePanelPosition();
    window.addEventListener('resize', updatePanelPosition);
    window.addEventListener('scroll', updatePanelPosition, true);
    return () => {
      window.removeEventListener('resize', updatePanelPosition);
      window.removeEventListener('scroll', updatePanelPosition, true);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={() => { cancelClose(); setOpen(true); }}
      onMouseLeave={scheduleClose}
    >
      {/* Trigger button */}
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-full items-center gap-2 whitespace-nowrap px-4 text-sm font-bold uppercase tracking-wide',
          'border-r border-[#111827]/15 pr-4',
          'transition-colors hover:bg-white/60 hover:text-[#111827]',
          open ? 'bg-white/70 text-[#111827]' : 'text-[#111827]',
        )}
      >
        <LayoutGrid className="h-4 w-4" aria-hidden />
        All Categories
        <ChevronRight
          className={cn('h-3 w-3 transition-transform duration-150', open && 'rotate-90')}
          aria-hidden
        />
      </button>

      {/* Dropdown panel — max-w-[min(900px,calc(100vw-2rem))] prevents viewport overflow */}
      {open && panelPosition && activeItem && createPortal((
        <div
          className="fixed z-[2000] flex rounded-b-lg border border-t-0 border-gray-200 bg-white shadow-2xl"
          style={panelPosition}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          role="dialog"
          aria-label="All categories menu"
        >
          {/* Left column — category list */}
          <nav className="w-52 shrink-0 border-r border-gray-100 py-3" aria-label="Category list">
            {categories.map((item, idx) => (
              <Link
                key={item.id}
                href={`/categories/${item.slug}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onFocus={() => setActiveIdx(idx)}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center justify-between px-5 py-2.5 text-sm transition-colors',
                  idx === safeIdx
                    ? 'bg-white font-semibold text-[#111827]'
                    : 'text-gray-700 hover:bg-white',
                )}
              >
                {item.name}
                {item.subcategories.length > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                )}
              </Link>
            ))}
          </nav>

          {/* Center — subcategory columns for active category */}
          <CategoryColumns
            category={activeItem}
            onNavigate={() => setOpen(false)}
          />

          {/* Right panel */}
          <div className="shrink-0 overflow-hidden py-6 pr-6">
            <RightPanel />
          </div>
        </div>
      ), document.body)}
    </div>
  );
}

/** Chunks a flat subcategory list into readable columns (~6 items each). */
function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function CategoryColumns({
  category,
  onNavigate,
}: {
  category: CategoryNode;
  onNavigate: () => void;
}) {
  const columns = useMemo(() => chunk(category.subcategories, 6), [category.subcategories]);

  if (columns.length === 0) {
    return (
      <div className="flex min-w-0 flex-1 items-center p-6 text-sm text-gray-500">
        <Link
          href={`/categories/${category.slug}`}
          onClick={onNavigate}
          className="font-semibold text-orange-500 hover:underline"
        >
          Shop {category.name} →
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap gap-6 overflow-hidden p-6">
      {columns.map((col, i) => (
        <div key={i} className="min-w-[140px]">
          {i === 0 && (
            <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-gray-400">
              Shop by Type
            </p>
          )}
          <ul className={cn('space-y-2.5', i > 0 && 'mt-[26px]')}>
            {col.map((sub) => (
              <li key={sub.id}>
                <Link
                  href={`/categories/${category.slug}?subcategory=${encodeURIComponent(sub.slug)}`}
                  onClick={onNavigate}
                  className="text-sm text-gray-700 transition-colors hover:text-orange-500"
                >
                  {sub.name}
                </Link>
              </li>
            ))}
          </ul>
          {i === columns.length - 1 && (
            <Link
              href={`/categories/${category.slug}`}
              onClick={onNavigate}
              className="mt-4 inline-block text-xs font-semibold text-orange-500 hover:underline"
            >
              View all →
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
