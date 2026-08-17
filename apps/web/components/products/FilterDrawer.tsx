'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FilterSidebar } from './FilterSidebar';

interface FacetItem {
  slug: string;
  name: string;
}

interface FilterDrawerProps {
  open: boolean;
  onClose: () => void;
  brands?: FacetItem[];
  ages?: FacetItem[];
  /** See FilterSidebar — search doesn't have a working age/discount backend filter yet. */
  showAgeAndDiscount?: boolean;
}

export function FilterDrawer({ open, onClose, brands, ages, showAgeAndDiscount }: FilterDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    if (open) {
      // Remember whatever had focus (the "Filter" button that opened this)
      // so we can restore it on close instead of dropping focus to <body>.
      triggerRef.current = document.activeElement as HTMLElement | null;
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
      const raf = requestAnimationFrame(() => closeButtonRef.current?.focus());
      return () => {
        cancelAnimationFrame(raf);
        document.removeEventListener('keydown', handleEscape);
        document.body.style.overflow = '';
        triggerRef.current?.focus();
      };
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      {/* Overlay */}
      <div 
        className="fixed inset-0 z-50 bg-black/40 transition-opacity" 
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Drawer Panel */}
      <div 
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-drawer-title"
        className="fixed bottom-0 left-0 right-0 z-50 bg-surface-snow rounded-t-mp-md max-h-[80vh] overflow-y-auto pb-[env(safe-area-inset-bottom)] transition-transform duration-300 ease-out"
      >
        <div className="flex items-center justify-between border-b border-border p-4 sticky top-0 bg-surface-snow z-10">
          <h2 id="filter-drawer-title" className="font-marketplace text-mp-lg font-bold">Filters</h2>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            className="rounded-full p-2 hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
            aria-label="Close filters"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          <FilterSidebar
            brands={brands}
            ages={ages}
            showAgeAndDiscount={showAgeAndDiscount}
            className="!block !w-full !max-h-none !sticky-none !overflow-visible !static"
          />
        </div>
        
        <div className="sticky bottom-0 border-t border-border bg-surface-snow p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            onClick={onClose}
            className="w-full rounded-mp-sm bg-spark-500 py-3 font-marketplace text-mp-md font-bold text-white hover:bg-spark-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-700"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </>
  );
}
