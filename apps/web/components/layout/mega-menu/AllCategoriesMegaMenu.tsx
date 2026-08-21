'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { LayoutGrid, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { AGE_BANDS, CATEGORY_NAV, PRICE_BANDS, TRENDING_NAV } from '@/lib/navigation';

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

export function AllCategoriesMegaMenu() {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [panelPosition, setPanelPosition] = useState<{ left: number; top: number; width: number } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeItem = CATEGORY_NAV[activeIdx]!;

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
      {open && panelPosition && createPortal((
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
            {CATEGORY_NAV.map((item, idx) => (
              <Link
                key={item.href}
                href={item.href}
                onMouseEnter={() => setActiveIdx(idx)}
                onFocus={() => setActiveIdx(idx)}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center justify-between px-5 py-2.5 text-sm transition-colors',
                  idx === activeIdx
                    ? 'bg-white font-semibold text-[#111827]'
                    : 'text-gray-700 hover:bg-white',
                  'highlight' in item && item.highlight && 'font-bold text-[#111827]',
                )}
              >
                {item.label}
                {item.columns.length > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                )}
              </Link>
            ))}
          </nav>

          {/* Center — subcategory columns for active category */}
          <div className="flex min-w-0 flex-1 flex-wrap gap-6 overflow-hidden p-6">
            {activeItem.columns.length > 0 ? (
              <div className="flex min-w-0 flex-wrap gap-6">
                {activeItem.columns.map((col) => (
                  <div key={col.title} className="min-w-[140px]">
                    <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-gray-400">
                      {col.title}
                    </p>
                    <ul className="space-y-2.5">
                      {col.links.map((label) => (
                        <li key={label}>
                          <Link
                            href={activeItem.href}
                            onClick={() => setOpen(false)}
                            className="text-sm text-gray-700 transition-colors hover:text-orange-500"
                          >
                            {label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={activeItem.href}
                      onClick={() => setOpen(false)}
                      className="mt-4 inline-block text-xs font-semibold text-orange-500 hover:underline"
                    >
                      View all →
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center text-sm text-gray-500">
                <Link
                  href={activeItem.href}
                  onClick={() => setOpen(false)}
                  className="font-semibold text-orange-500 hover:underline"
                >
                  Shop {activeItem.label} →
                </Link>
              </div>
            )}

            {/* Right panel */}
            <RightPanel />
          </div>
        </div>
      ), document.body)}
    </div>
  );
}
