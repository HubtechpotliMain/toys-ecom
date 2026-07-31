'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@repo/ui/dialog';
import { Input } from '@repo/ui/input';
import { cn } from '@repo/ui/utils';
import { navigation, canAccessNavItem, type NavItem } from '@/lib/navigation';
import { useAdminAuthStore } from '@/lib/auth-store';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const profile = useAdminAuthStore((s) => s.profile);
  const permissions = profile?.permissions ?? [];
  const role = profile?.role;

  const navItems = useMemo(() => {
    const items: NavItem[] = [];
    for (const group of navigation) {
      for (const item of group.items) {
        if (canAccessNavItem(item, permissions, role)) items.push(item);
      }
    }
    return items;
  }, [permissions, role]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems.slice(0, 12);
    return navItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.href.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [navItems, query]);

  const productSearchHref = useMemo(() => {
    const q = query.trim();
    if (q.length < 2) return null;
    return `/products?q=${encodeURIComponent(q)}`;
  }, [query]);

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
      const total = filtered.length + (productSearchHref ? 1 : 0);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % Math.max(total, 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + Math.max(total, 1)) % Math.max(total, 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (productSearchHref && activeIndex === 0 && filtered.length === 0) {
          go(productSearchHref);
          return;
        }
        const offset = productSearchHref ? 1 : 0;
        if (productSearchHref && activeIndex === 0) {
          go(productSearchHref);
        } else {
          const item = filtered[activeIndex - offset];
          if (item) go(item.href);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, productSearchHref, go]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <div className="flex items-center gap-2 border-b border-black/[0.04] px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages or products…"
            className="h-12 border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline">
            ESC
          </kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-2">
          {productSearchHref && (
            <li>
              <button
                type="button"
                onClick={() => go(productSearchHref)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm',
                  activeIndex === 0 ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>
                  Search products for <span className="font-medium">&ldquo;{query.trim()}&rdquo;</span>
                </span>
              </button>
            </li>
          )}
          {filtered.map((item, i) => {
            const index = i + (productSearchHref ? 1 : 0);
            const Icon = item.icon;
            return (
              <li key={`${item.href}-${item.title}`}>
                <button
                  type="button"
                  onClick={() => go(item.href)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm',
                    activeIndex === index
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 opacity-70" />
                  <span className="font-medium">{item.title}</span>
                  <span
                    className={cn(
                      'ml-auto truncate text-xs',
                      activeIndex === index ? 'opacity-70' : 'text-muted-foreground',
                    )}
                  >
                    {item.href}
                  </span>
                </button>
              </li>
            );
          })}
          {!filtered.length && !productSearchHref && (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">No results</li>
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
