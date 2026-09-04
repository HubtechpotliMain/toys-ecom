'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Package, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@repo/ui/dialog';
import { cn } from '@repo/ui/utils';
import { flattenNavigation } from '@/lib/navigation';
import { useAdminAuthStore } from '@/lib/auth-store';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MAX_RESULTS = 14;

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);
  const profile = useAdminAuthStore((s) => s.profile);
  const permissions = useMemo(() => profile?.permissions ?? [], [profile]);
  const role = profile?.role;

  const navItems = useMemo(
    () => flattenNavigation(permissions, role),
    [permissions, role],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems.slice(0, MAX_RESULTS);
    // Title matches rank above group/path matches so "orders" lands on Orders
    // rather than on the first route that merely contains the word.
    const scored = navItems
      .map((item) => {
        const title = item.title.toLowerCase();
        if (title === q) return { item, score: 0 };
        if (title.startsWith(q)) return { item, score: 1 };
        if (title.includes(q)) return { item, score: 2 };
        if (item.group.toLowerCase().includes(q)) return { item, score: 3 };
        if (item.href.toLowerCase().includes(q)) return { item, score: 4 };
        return null;
      })
      .filter((v): v is { item: (typeof navItems)[number]; score: number } => v !== null)
      .sort((a, b) => a.score - b.score);
    return scored.slice(0, MAX_RESULTS).map((s) => s.item);
  }, [navItems, query]);

  const productSearchHref = useMemo(() => {
    const q = query.trim();
    if (q.length < 2) return null;
    return `/products?q=${encodeURIComponent(q)}`;
  }, [query]);

  /** Flat list of everything selectable, so arrow keys need no offset maths. */
  const options = useMemo(() => {
    const list: Array<{ key: string; href: string }> = [];
    if (productSearchHref) list.push({ key: 'product-search', href: productSearchHref });
    for (const item of filtered) list.push({ key: `${item.groupId}-${item.href}`, href: item.href });
    return list;
  }, [filtered, productSearchHref]);

  const go = useCallback(
    (href: string) => {
      onOpenChange(false);
      setQuery('');
      router.push(href);
    },
    [onOpenChange, router],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (!options.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + options.length) % options.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target = options[activeIndex];
        if (target) go(target.href);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, options, activeIndex, go]);

  // Keep the highlighted row inside the scroll viewport.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const offset = productSearchHref ? 1 : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-black/[0.06] px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, or search products…"
            aria-label="Search pages and products"
            className="h-14 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-black/[0.08] bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            ESC
          </kbd>
        </div>

        <ul ref={listRef} className="kj-scroll max-h-[22rem] overflow-y-auto p-2">
          {productSearchHref && (
            <li>
              <button
                type="button"
                data-active={activeIndex === 0}
                onClick={() => go(productSearchHref)}
                onMouseEnter={() => setActiveIndex(0)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                  activeIndex === 0 ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                <Package className="h-4 w-4 shrink-0 opacity-70" />
                <span className="truncate">
                  Search products for{' '}
                  <span className="font-semibold">&ldquo;{query.trim()}&rdquo;</span>
                </span>
                <CornerDownLeft className="ml-auto h-3.5 w-3.5 shrink-0 opacity-50" />
              </button>
            </li>
          )}

          {filtered.map((item, i) => {
            const index = i + offset;
            const active = activeIndex === index;
            const Icon = item.icon;
            return (
              <li key={`${item.groupId}-${item.href}`}>
                <button
                  type="button"
                  data-active={active}
                  onClick={() => go(item.href)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                    active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 opacity-70" />
                  <span className="truncate font-medium">{item.title}</span>
                  <span
                    className={cn(
                      'ml-auto shrink-0 truncate text-xs',
                      active ? 'opacity-75' : 'text-muted-foreground',
                    )}
                  >
                    {item.group}
                  </span>
                </button>
              </li>
            );
          })}

          {!options.length && (
            <li className="px-3 py-8 text-center text-sm text-muted-foreground">
              No matching pages.
            </li>
          )}
        </ul>

        <div className="flex items-center gap-4 border-t border-black/[0.06] bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">↑</kbd>{' '}
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">↓</kbd> navigate
          </span>
          <span>
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">↵</kbd> open
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
