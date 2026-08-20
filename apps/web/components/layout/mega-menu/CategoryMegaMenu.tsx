'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { cn } from '@/lib/utils';
import type { CategoryNode, Subcategory } from '@/lib/api-types';

interface CategoryMegaMenuProps {
  item: CategoryNode;
}

/**
 * Category nav item with an optional hover/keyboard mega-menu of subcategory
 * columns. Opens on pointer hover (with a short close delay so moving into
 * the panel doesn't dismiss it) and on click/Enter/Space via the trigger
 * button; Radix Popover provides Escape-to-close and click-outside for free.
 */
export function CategoryMegaMenu({ item }: CategoryMegaMenuProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const href = `/categories/${item.slug}`;
  const hasColumns = item.subcategories && item.subcategories.length > 0;
  const active = pathname === href || pathname.startsWith(`${href}/`);

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };

  if (!hasColumns) {
    return (
      <Link
        href={href}
        className={cn(
          'inline-flex h-11 shrink-0 items-center whitespace-nowrap border-b-2 border-transparent px-4 text-[13px] font-bold tracking-[0.02em] text-[#111827] transition-colors duration-150',
          'hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-spark-500)]',
          active && 'bg-white/90 text-[#111827]',
          item.isFeatured && 'font-extrabold text-[#111827]',
        )}
      >
        {item.name}
      </Link>
    );
  }

  const chunkSize = 6;
  const columns: Subcategory[][] = [];
  for (let i = 0; i < item.subcategories.length; i += chunkSize) {
    columns.push(item.subcategories.slice(i, i + chunkSize));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div 
        className="flex shrink-0 items-center"
        onMouseEnter={() => { cancelClose(); setOpen(true); }} 
        onMouseLeave={scheduleClose}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-expanded={open}
            aria-haspopup="true"
            className={cn(
              'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-4 text-[13px] font-bold tracking-[0.02em] text-[#111827] transition-colors duration-150',
              'hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-spark-500)]',
              open && 'border-[#111827]/15 bg-white text-[#111827]',
              active && !open && 'bg-white/85',
              item.isFeatured && 'font-extrabold text-[#111827]',
            )}
          >
            <span>{item.name}</span>
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={4}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="z-[1500] flex w-auto min-w-[360px] gap-8 border border-[#d1d5db] bg-white p-6 shadow-[0_14px_30px_rgba(17,24,39,0.12)]"
        >
          {columns.map((col, colIdx) => (
            <div key={colIdx} className="min-w-[140px]">
              {colIdx === 0 && (
                <p className="mb-mp-5 text-mp-xs font-semibold uppercase tracking-wide text-mp-text-tertiary">
                  Shop by Category
                </p>
              )}
              {colIdx > 0 && <div className="mb-mp-5 h-4" aria-hidden />}
              <ul className="flex flex-col gap-mp-4">
                {col.map((sub) => (
                  <li key={sub.id}>
                    <Link
                      href={`${href}?subcategory=${sub.slug}`}
                      className={cn(
                        'text-mp-sm text-mp-text-secondary transition-colors duration-mp-instant hover:text-mp-brand-primary',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
                      )}
                      onClick={() => setOpen(false)}
                    >
                      {sub.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {/* Also include a "View All" link at the bottom of the first column or somewhere if needed, but for now we just list them */}
        </PopoverContent>
      </div>
    </Popover>
  );
}
