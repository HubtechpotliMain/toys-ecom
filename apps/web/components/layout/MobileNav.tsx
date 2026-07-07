'use client';

import Link from 'next/link';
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

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 lg:hidden"
            onClick={onClose}
            aria-hidden
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="fixed inset-y-0 left-0 z-50 flex w-full max-w-sm flex-col bg-surface-snow shadow-floating lg:hidden"
            role="dialog"
            aria-label="Mobile navigation"
          >
            <div className="flex items-center justify-between border-b px-4 py-4">
              <span className="text-lg font-bold text-joy-700">Menu</span>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close menu">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="border-b p-4">
              <SearchBar autoFocus />
            </div>
            <nav className="flex-1 overflow-y-auto p-4">
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-md px-2 py-3 text-left font-medium"
                onClick={() => setExploreOpen(!exploreOpen)}
              >
                Explore
                <ChevronDown className={cn('h-4 w-4 transition-transform', exploreOpen && 'rotate-180')} />
              </button>
              {exploreOpen && (
                <ul className="mb-4 ml-2 space-y-1 border-l pl-3">
                  <li>
                    <Link href="/explore" className="block rounded-md px-2 py-2 text-sm font-medium hover:bg-surface-mist" onClick={onClose}>
                      Explore hub
                    </Link>
                  </li>
                  {(discovery?.interest ?? []).map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/explore/interest/${item.slug}`}
                        className="block rounded-md px-2 py-2 text-sm hover:bg-surface-mist"
                        onClick={onClose}
                      >
                        {item.emoji} {item.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {MAIN_NAV.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="block rounded-md px-2 py-3 font-medium hover:bg-surface-mist"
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
                  className="flex items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-surface-mist"
                  onClick={onClose}
                >
                  <span>{age.emoji}</span> {age.label}
                </Link>
              ))}
            </nav>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
