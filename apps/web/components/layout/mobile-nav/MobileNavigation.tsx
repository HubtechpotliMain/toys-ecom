'use client';

import { useCallback, useEffect, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MobileStationHeader } from '@/components/layout/mobile-nav/MobileStationHeader';
import { MobileNavSections } from '@/components/layout/mobile-nav/MobileNavSections';
import { RecentlyVisited } from '@/components/layout/mobile-nav/RecentlyVisited';
import { mobileNavBackdrop, mobileNavDrawer } from '@/components/layout/mobile-nav/MobileNavMotion';
import { overlayMotion } from '@/lib/header-motion';
import { loadRecentlyViewed } from '@/lib/search/recently-viewed';
import { catalogApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

interface MobileNavigationProps {
  open: boolean;
  onClose: () => void;
}

export function MobileNavigation({ open, onClose }: MobileNavigationProps) {
  const reducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const { data: brands = [] } = useQuery({
    queryKey: queryKeys.brands,
    queryFn: async () => (await catalogApi.getBrands()).data ?? [],
    enabled: open,
    staleTime: 60_000,
  });

  // Same live source that drives the header category bar and the homepage —
  // the drawer used to invent its own "platform" taxonomy instead.
  const { data: categories = [] } = useQuery({
    queryKey: ['nav', 'categories'],
    queryFn: async () => {
      const res = await catalogApi.getHeaderCategoryNavigation();
      return res.data?.enabled ? res.data.categories : [];
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });
  const recentlyVisited = useMemo(() => (open ? loadRecentlyViewed() : []), [open]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (!open) return;
    // Remember whatever had focus (the hamburger button that opened this)
    // so we can restore it on close instead of dropping focus to <body>.
    triggerRef.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    const t = requestAnimationFrame(() => closeButtonRef.current?.focus());
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(t);
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKeyDown);
      triggerRef.current?.focus();
    };
  }, [open, handleKeyDown]);

  const drawerMotion = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { x: 0, opacity: 1, transition: { duration: 0 } },
        exit: { opacity: 0, transition: { duration: overlayMotion.closeDuration } },
      }
    : mobileNavDrawer;

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            key="mobile-nav-backdrop"
            initial={reducedMotion ? false : mobileNavBackdrop.initial}
            animate={mobileNavBackdrop.animate}
            exit={mobileNavBackdrop.exit}
            className="fixed inset-0 z-overlay bg-surface-ink/25 backdrop-blur-md lg:hidden"
            onClick={onClose}
            aria-hidden
          />
          <motion.aside
            key="mobile-nav-drawer"
            ref={panelRef}
            initial={drawerMotion.initial}
            animate={drawerMotion.animate}
            exit={drawerMotion.exit}
            className={cn(
              'fixed inset-y-0 left-0 z-modal flex w-full max-w-[min(100vw,24rem)] flex-col lg:hidden',
              'border-r border-border/30 bg-surface-snow/95 shadow-floating backdrop-blur-xl',
              'bg-[linear-gradient(180deg,hsl(var(--surface-snow))_0%,hsl(var(--surface-cloud))_100%)]',
            )}
            role="dialog"
            aria-modal="true"
            aria-label="Shop menu"
          >
            <MobileStationHeader onClose={onClose} closeButtonRef={closeButtonRef} />
            <div className="flex-1 overflow-y-auto overscroll-contain">
              <MobileNavSections categories={categories} brands={brands} onNavigate={onClose} />
              <RecentlyVisited products={recentlyVisited} onNavigate={onClose} />
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
