'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Command } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@repo/ui/dialog';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { catalogApi } from '@/lib/api';
import type { SearchResult } from '@/lib/api-types';
import { AGE_BANDS } from '@/lib/navigation';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const RECENT_KEY = 'kj_recent_searches';

function loadRecent(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

function saveRecent(q: string) {
  const recent = loadRecent().filter((r) => r !== q);
  recent.unshift(q);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, 8)));
}

export function FloatingSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) setRecent(loadRecent());
  }, [open]);

  const runSearch = useCallback(async (q: string) => {
    setQuery(q);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.length < 2) {
      setResults(null);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await catalogApi.search(q, 8);
        setResults(res.data ?? null);
        setActiveIndex(0);
      } catch {
        setResults(null);
      }
    }, 250);
  }, []);

  const items = results
    ? [
        ...results.products.map((p) => ({ type: 'product' as const, label: p.name, href: `/products/${p.slug}` })),
        ...results.categories.map((c) => ({ type: 'category' as const, label: c.name, href: `/categories/${c.slug}` })),
        ...results.brands.map((b) => ({ type: 'brand' as const, label: b.name, href: `/brands/${b.slug}` })),
      ]
    : [];

  const go = (href: string, label?: string) => {
    if (label) saveRecent(label);
    setOpen(false);
    router.push(href);
  };

  const submit = () => {
    const q = query.trim();
    if (!q) return;
    saveRecent(q);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, items.length - 1));
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (items[activeIndex]) go(items[activeIndex].href, items[activeIndex].label);
      else submit();
    }
    if (e.key === 'Escape') setOpen(false);
  };

  const panel = (
    <>
      <div className="border-b p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => runSearch(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search toys, brands, interests…"
            className="pl-9"
            autoFocus
          />
        </div>
      </div>
      <div className="max-h-[min(70vh,24rem)] flex-1 overflow-y-auto p-2 sm:max-h-80">
        {items.length > 0 ? (
          <ul className="space-y-0.5">
            {items.map((item, i) => (
              <li key={`${item.type}-${item.href}`}>
                <button
                  type="button"
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm',
                    i === activeIndex ? 'bg-surface-mist' : 'hover:bg-surface-mist',
                  )}
                  onClick={() => go(item.href, item.label)}
                >
                  <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        ) : query.length < 2 ? (
          <div className="space-y-4 p-2">
            {recent.length > 0 && (
              <div>
                <p className="mb-2 text-tiny uppercase text-muted-foreground">Recent</p>
                <div className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className="rounded-full border px-3 py-1 text-sm hover:bg-surface-mist"
                      onClick={() => runSearch(r)}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="mb-2 text-tiny uppercase text-muted-foreground">Explore by age</p>
              <div className="flex flex-wrap gap-2">
                {AGE_BANDS.slice(0, 4).map((age) => (
                  <Link
                    key={age.href}
                    href={age.href}
                    className="rounded-full border px-3 py-1 text-sm hover:bg-surface-mist"
                    onClick={() => setOpen(false)}
                  >
                    {age.emoji} {age.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="p-4 text-sm text-muted-foreground">No results. Try a different term.</p>
        )}
      </div>
    </>
  );

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="hidden gap-2 lg:flex"
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4" />
        <span className="text-muted-foreground">Search…</span>
        <kbd className="pointer-events-none hidden rounded border bg-muted px-1.5 text-tiny sm:inline">
          <Command className="mr-0.5 inline h-3 w-3" />K
        </kbd>
      </Button>

      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={() => setOpen(true)}
        aria-label="Search"
      >
        <Search className="h-5 w-5" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={cn(
            'flex flex-col gap-0 overflow-hidden p-0',
            'max-sm:fixed max-sm:inset-0 max-sm:h-full max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0',
            'sm:max-w-lg',
          )}
        >
          <DialogTitle className="sr-only">Search toys</DialogTitle>
          {panel}
        </DialogContent>
      </Dialog>
    </>
  );
}
