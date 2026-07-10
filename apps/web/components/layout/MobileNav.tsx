'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronDown } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { SearchBar } from '@/components/search/SearchBar';
import { AGE_BANDS, MAIN_NAV } from '@/lib/navigation';
import type { DiscoveryNavTree } from '@/lib/api-types';
import { useState } from 'react';
import { cn } from '@/lib/utils';

interface MobileNavProps {
  open: boolean;
  onClose: () => void;
  discovery: DiscoveryNavTree | null;
}

export function MobileNav({ open, onClose, discovery }: MobileNavProps) {
  const [exploreOpen, setExploreOpen] = useState(true);
  const panelRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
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
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, handleKeyDown]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-overlay bg-foreground/50 backdrop-blur-sm lg:hidden"
            onClick={onClose}
            aria-hidden
          />
          <motion.aside
            ref={panelRef}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="fixed inset-y-0 left-0 z-modal flex w-full max-w-sm flex-col bg-surface-snow shadow-floating lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
          >
            <div className="flex h-16 items-center justify-between border-b px-4">
              <span className="font-display text-lg font-bold text-joy-700">Menu</span>
              <Button ref={closeButtonRef} variant="ghost" size="icon" onClick={onClose} aria-label="Close menu">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="border-b p-4">
              <SearchBar autoFocus={false} />
            </div>
            <nav className="flex-1 overflow-y-auto p-4" aria-label="Mobile">
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-button px-2 py-3 text-left font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setExploreOpen(!exploreOpen)}
                aria-expanded={exploreOpen}
              >
                Explore
                <ChevronDown className={cn('h-4 w-4 transition-transform duration-swift', exploreOpen && 'rotate-180')} />
              </button>
              {exploreOpen && (
                <ul className="mb-4 ml-2 space-y-1 border-l pl-3">
                  <li>
                    <Link href="/explore" className="block rounded-button px-2 py-2 text-body-sm font-medium hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={onClose}>
                      Explore hub
                    </Link>
                  </li>
                  {(discovery?.interest ?? []).map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/explore/interest/${item.slug}`}
                        className="block rounded-button px-2 py-2 text-body-sm hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={onClose}
                      >
                        {item.emoji ?? item.icon} {item.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {MAIN_NAV.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="block rounded-button px-2 py-3 font-medium hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={onClose}
                >
                  {link.label}
                </Link>
              ))}
              <p className="mt-4 mb-2 px-2 text-label uppercase text-muted-foreground">Explore by age</p>
              {AGE_BANDS.map((age) => (
                <Link
                  key={age.href}
                  href={age.href}
                  className="flex items-center gap-2 rounded-button px-2 py-2 text-body-sm hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={onClose}
                >
                  <span aria-hidden>{age.emoji}</span> {age.label}
                </Link>
              ))}
            </nav>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
