'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Bell, ChevronRight, Plus, Search } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';
import { CommandPalette } from '@/components/command-palette';
import { buildBreadcrumbs } from '@/lib/navigation';
import { useAdminPermissions } from '@/lib/permissions';

const STOREFRONT_URL = process.env.NEXT_PUBLIC_WEB_URL ?? 'https://khilonajunction.com';

export function Topbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { can } = useAdminPermissions();
  const crumbs = buildBreadcrumbs(pathname ?? '/');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A page with its own palette (the product wizard) claims Ctrl/Cmd+K
      // first and marks the event handled; opening both stacked two dialogs.
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-4 border-b border-black/[0.05] bg-[#F8F9FB]/85 px-6 backdrop-blur-md xl:px-8">
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
          <ol className="flex min-w-0 items-center gap-1 text-sm">
            {crumbs.map((crumb, i) => {
              const last = i === crumbs.length - 1;
              return (
                <li key={`${crumb.label}-${i}`} className="flex min-w-0 items-center gap-1">
                  {i > 0 && (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
                  )}
                  {crumb.href && !last ? (
                    <Link
                      href={crumb.href}
                      className="truncate text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={cn(
                        'truncate',
                        last ? 'font-semibold text-foreground' : 'text-muted-foreground',
                      )}
                      aria-current={last ? 'page' : undefined}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Search pages and products"
          className="flex h-9 w-64 shrink-0 items-center gap-2.5 rounded-lg border border-black/[0.06] bg-card px-3 text-sm text-muted-foreground shadow-soft transition-colors hover:border-black/10 hover:text-foreground xl:w-80"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">Search…</span>
          <kbd className="rounded border border-black/[0.08] bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            Ctrl K
          </kbd>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {can('notifications:write') && (
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-muted-foreground hover:text-foreground"
              asChild
            >
              <Link href="/notifications" aria-label="Notifications" title="Notifications">
                <Bell className="h-4 w-4" />
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-muted-foreground hover:text-foreground"
            asChild
          >
            <a
              href={STOREFRONT_URL}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="Open storefront"
              title="Open storefront"
            >
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </Button>
          {/* A reviewer cannot create a product, so offering the button only
              buys them a 403 on the next screen. */}
          {can('plm:write') && (
            <Button size="sm" className="h-9 gap-1.5 font-semibold" asChild>
              <Link href="/products/new">
                <Plus className="h-4 w-4" />
                New product
              </Link>
            </Button>
          )}
        </div>
      </header>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </>
  );
}
