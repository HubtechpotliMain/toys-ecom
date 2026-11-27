'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Loader2, Package, Search, ShoppingBag, Users } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@repo/ui/dialog';
import { cn } from '@repo/ui/utils';
import { flattenNavigation } from '@/lib/navigation';
import { useAdminAuthStore } from '@/lib/auth-store';
import { useAdminPermissions } from '@/lib/permissions';
import { recordSearchesFor, useRecordSearch, type RecordKind } from '@/components/command-palette-search';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MAX_PAGES = 14;
const KIND_ICON: Record<RecordKind, typeof Package> = { product: Package, order: ShoppingBag, customer: Users };
const LIST_HREF: Record<RecordKind, string> = { product: '/products', order: '/orders', customer: '/customers' };

type Option = {
  id: string;
  href: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: typeof Package;
};

/**
 * Global admin search (Ctrl/Cmd+K): pages the admin can open, plus live
 * product, order and customer records. Record search runs only for the
 * resources this admin holds the read permission for, and every endpoint
 * enforces that permission again on the server.
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);
  const listboxId = useId();
  const profile = useAdminAuthStore((s) => s.profile);
  const permissions = useMemo(() => profile?.permissions ?? [], [profile]);
  const role = profile?.role;
  const { can } = useAdminPermissions();

  const navItems = useMemo(() => flattenNavigation(permissions, role), [permissions, role]);
  const recordKinds = useMemo(() => recordSearchesFor(can), [can]);
  const recordGroups = useRecordSearch(query, open, recordKinds);

  const pages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems.slice(0, MAX_PAGES);
    // Title matches rank above group/path matches so "orders" lands on Orders
    // rather than on the first route that merely contains the word.
    return navItems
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
      .sort((a, b) => a.score - b.score)
      .slice(0, MAX_PAGES)
      .map((s) => s.item);
  }, [navItems, query]);

  /** Everything selectable, in display order, so arrow keys need no offset maths. */
  const sections = useMemo(() => {
    const q = query.trim();
    const out: Array<{ label: string; status?: string; options: Option[] }> = [];
    for (const g of recordGroups) {
      const options: Option[] = g.items.map((r) => ({
        id: r.key,
        href: r.href,
        group: g.label,
        title: r.title,
        subtitle: r.subtitle,
        icon: KIND_ICON[r.kind],
      }));
      if (g.status === 'ready' && g.items.length) {
        options.push({
          id: `all-${g.kind}`,
          href: `${LIST_HREF[g.kind]}?q=${encodeURIComponent(q)}`,
          group: g.label,
          title: `All ${g.label.toLowerCase()} matching “${q}”`,
          icon: Search,
        });
      }
      out.push({ label: g.label, status: g.status, options });
    }
    out.push({
      label: 'Pages',
      options: pages.map((item) => ({
        id: `page-${item.groupId}-${item.href}`,
        href: item.href,
        group: item.group,
        title: item.title,
        icon: item.icon,
      })),
    });
    return out;
  }, [pages, query, recordGroups]);

  const options = useMemo(() => sections.flatMap((s) => s.options), [sections]);
  const active = options[Math.min(activeIndex, options.length - 1)];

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

  // Keep the highlighted row inside the scroll viewport.
  useEffect(() => {
    if (!active) return;
    document.getElementById(`${listboxId}-${active.id}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, listboxId]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (!options.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + options.length) % options.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active) go(active.href);
    }
    // Escape is handled by the dialog.
  };

  const loading = recordGroups.some((g) => g.status === 'loading');
  let index = -1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Search the admin</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-black/[0.06] px-4">
          {loading ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search products, orders (number or AWB), customers, or jump to a page…"
            aria-label="Search products, orders, customers and pages"
            role="combobox"
            aria-expanded
            aria-controls={listboxId}
            aria-activedescendant={active ? `${listboxId}-${active.id}` : undefined}
            aria-autocomplete="list"
            maxLength={100}
            className="h-14 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-black/[0.08] bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            ESC
          </kbd>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {loading ? 'Searching' : `${options.length} results`}
        </p>

        <ul ref={listRef} id={listboxId} role="listbox" aria-label="Results" className="kj-scroll max-h-[24rem] overflow-y-auto p-2">
          {sections.map((section) => (
            <li key={section.label} role="presentation" className="mb-1">
              <div className="flex items-center justify-between px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <span>{section.label}</span>
                {section.status === 'loading' ? <span className="normal-case">Searching…</span> : null}
                {section.status === 'error' ? <span className="normal-case text-destructive">Couldn’t load</span> : null}
                {section.status === 'forbidden' ? <span className="normal-case">No access</span> : null}
                {section.status === 'ready' && !section.options.length ? <span className="normal-case">No matches</span> : null}
              </div>
              <ul role="group" aria-label={section.label}>
                {section.options.map((opt) => {
                  index += 1;
                  const i = index;
                  const isActive = active?.id === opt.id;
                  const Icon = opt.icon;
                  return (
                    <li
                      key={opt.id}
                      id={`${listboxId}-${opt.id}`}
                      role="option"
                      aria-selected={isActive}
                      onClick={() => go(opt.href)}
                      onMouseEnter={() => setActiveIndex(i)}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                        isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{opt.title}</span>
                        {opt.subtitle ? (
                          <span className={cn('block truncate text-xs', isActive ? 'opacity-80' : 'text-muted-foreground')}>
                            {opt.subtitle}
                          </span>
                        ) : null}
                      </span>
                      {isActive ? <CornerDownLeft className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden /> : null}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
          {!options.length && !loading ? (
            <li role="presentation" className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nothing matches “{query.trim()}”.
            </li>
          ) : null}
        </ul>

        <div className="flex items-center gap-4 border-t border-black/[0.06] bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">↑</kbd>{' '}
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">↓</kbd> navigate
          </span>
          <span>
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">↵</kbd> open
          </span>
          <span>
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">Ctrl</kbd>{' '}
            <kbd className="rounded border border-black/[0.08] bg-card px-1 py-0.5">K</kbd> toggle
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
