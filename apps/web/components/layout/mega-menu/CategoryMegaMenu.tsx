'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { cn } from '@/lib/utils';
import type { CATEGORY_NAV } from '@/lib/navigation';

type CategoryNavItem = (typeof CATEGORY_NAV)[number];

interface CategoryMegaMenuProps {
  item: CategoryNavItem;
}

/**
 * Category nav item with an optional hover/keyboard mega-menu of subcategory
 * columns. Opens on pointer hover (with a short close delay so moving into
 * the panel doesn't dismiss it) and on click/Enter/Space via the trigger
 * button; Radix Popover provides Escape-to-close and click-outside for free.
 */
export function CategoryMegaMenu({ item }: CategoryMegaMenuProps) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasColumns = item.columns.length > 0;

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
        href={item.href}
        className={cn(
          'inline-flex h-full shrink-0 items-center whitespace-nowrap px-mp-6 text-mp-sm font-medium uppercase tracking-wide',
          'text-mp-text-primary transition-colors duration-mp-instant hover:text-mp-brand-primary',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
          'highlight' in item && item.highlight && 'font-bold text-mp-error',
        )}
      >
        {item.label}
      </Link>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div onMouseEnter={() => { cancelClose(); setOpen(true); }} onMouseLeave={scheduleClose}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-expanded={open}
            aria-haspopup="true"
            className={cn(
              'inline-flex h-full shrink-0 items-center whitespace-nowrap px-mp-6 text-mp-sm font-medium uppercase tracking-wide',
              'text-mp-text-primary transition-colors duration-mp-instant hover:text-mp-brand-primary',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
              open && 'text-mp-brand-primary',
            )}
          >
            {item.label}
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={0}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="z-[1500] flex w-auto min-w-[320px] gap-mp-11 rounded-mp-xs border border-mp-border bg-mp-surface-raised p-mp-9 shadow-md"
        >
          {item.columns.map((col) => (
            <div key={col.title} className="min-w-[140px]">
              <p className="mb-mp-5 text-mp-xs font-semibold uppercase tracking-wide text-mp-text-tertiary">
                {col.title}
              </p>
              <ul className="flex flex-col gap-mp-4">
                {col.links.map((label) => (
                  <li key={label}>
                    <Link
                      href={item.href}
                      className={cn(
                        'text-mp-sm text-mp-text-secondary transition-colors duration-mp-instant hover:text-mp-brand-primary',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
                      )}
                      onClick={() => setOpen(false)}
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </PopoverContent>
      </div>
    </Popover>
  );
}
