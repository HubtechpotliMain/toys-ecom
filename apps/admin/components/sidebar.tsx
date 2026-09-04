'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronRight, LogOut, Search, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { cn } from '@repo/ui/utils';
import {
  navigation,
  canAccessNavItem,
  findNavMatch,
  type NavGroup,
  type NavItem,
} from '@/lib/navigation';
import { getCurrentAdmin, logoutAdmin } from '@/lib/auth';
import { queryKeys } from '@/lib/query-keys';
import { useAdminAuthStore } from '@/lib/auth-store';
import { isAuthFailure } from '@/lib/api-client';
import { sessionManager } from '@/lib/session-manager';
import { unsavedWorkRegistry } from '@/lib/unsaved-work';
import { useAdminShell } from '@/lib/admin-shell-context';

const OPEN_GROUPS_KEY = 'kj_admin_sidebar_open_groups';

function readOpenGroups(): string[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OPEN_GROUPS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : null;
  } catch {
    return null;
  }
}

function writeOpenGroups(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable — the sidebar still works, it just forgets */
  }
}

function isItemActive(pathname: string, item: NavItem): boolean {
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { collapsed, toggleCollapsed } = useAdminShell();
  const cachedProfile = useAdminAuthStore((s) => s.profile);
  const profileHydrated = useAdminAuthStore((s) => s.profileHydrated);
  const [filter, setFilter] = useState('');
  const [openGroups, setOpenGroups] = useState<string[] | null>(null);
  const activeItemRef = useRef<HTMLAnchorElement | null>(null);

  const { data: admin } = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: getCurrentAdmin,
    staleTime: 60_000,
    retry: (count, error) => {
      if (isAuthFailure(error)) return false;
      return count < 1;
    },
  });

  const effectiveAdmin = admin ?? cachedProfile;
  const permissionsReady = Boolean(admin) || (profileHydrated && Boolean(cachedProfile));
  const permissions = useMemo(() => effectiveAdmin?.permissions ?? [], [effectiveAdmin]);
  const role = effectiveAdmin?.role;

  /** The group owning the current route — always rendered expanded. */
  const activeGroupId = useMemo(() => findNavMatch(pathname)?.group.id ?? null, [pathname]);

  // Restore the operator's own expanded groups. On a first visit only the group
  // they are actually in opens, so the rail is scannable instead of a wall of
  // 120 links.
  useEffect(() => {
    const stored = readOpenGroups();
    setOpenGroups(stored ?? (activeGroupId ? [activeGroupId] : ['dashboard']));
    // Runs once on mount: later route changes must not discard the operator's
    // manual expand/collapse choices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleGroup = useCallback((id: string) => {
    setOpenGroups((prev) => {
      const base = prev ?? [];
      const next = base.includes(id) ? base.filter((g) => g !== id) : [...base, id];
      writeOpenGroups(next);
      return next;
    });
  }, []);

  const query = filter.trim().toLowerCase();

  const visibleGroups = useMemo(() => {
    const out: Array<{ group: NavGroup; items: NavItem[] }> = [];
    for (const group of navigation) {
      let items = group.items.filter((item) =>
        !permissionsReady ? !item.permission : canAccessNavItem(item, permissions, role),
      );
      if (query) {
        items = items.filter(
          (item) =>
            item.title.toLowerCase().includes(query) ||
            item.href.toLowerCase().includes(query) ||
            group.label.toLowerCase().includes(query),
        );
      }
      if (items.length) out.push({ group, items });
    }
    return out;
  }, [permissions, permissionsReady, query, role]);

  // Keep the current page visible in a long rail.
  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [pathname, openGroups]);

  const handleLogout = async () => {
    if (unsavedWorkRegistry.hasDirty()) {
      const ok = window.confirm(
        'Are you sure you want to sign out?\n\nYou may have unsaved changes.',
      );
      if (!ok) return;
    }
    await logoutAdmin();
    sessionManager.reset();
    router.push('/login');
  };

  const initials = effectiveAdmin
    ? `${effectiveAdmin.firstName?.[0] ?? ''}${effectiveAdmin.lastName?.[0] ?? ''}`.toUpperCase() ||
      effectiveAdmin.email.slice(0, 2).toUpperCase()
    : '';

  return (
    <aside
      className={cn(
        'm-3 flex h-[calc(100vh-1.5rem)] shrink-0 flex-col rounded-[14px] bg-[var(--admin-sidebar-bg,#FFFBEA)] shadow-soft transition-[width] duration-200',
        collapsed ? 'w-[68px]' : 'w-[264px]',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center gap-2 px-4',
          collapsed && 'justify-center px-2',
        )}
      >
        <Link
          href="/dashboard"
          className="flex min-w-0 items-center gap-2 overflow-hidden"
          aria-label="Khilona Junction admin home"
        >
          <BrandLogo variant={collapsed ? 'mark' : 'full'} className={collapsed ? 'h-8' : 'h-9'} />
        </Link>
        {!collapsed && (
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={() => toggleCollapsed()}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        )}
      </div>

      {collapsed ? (
        <div className="flex justify-center pb-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={() => toggleCollapsed()}
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="px-3 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter menu…"
              aria-label="Filter navigation"
              className="h-9 w-full rounded-lg border border-black/[0.06] bg-white/70 pl-8 pr-8 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:bg-white"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      <nav
        aria-label="Admin sections"
        className="kj-scroll flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-2"
      >
        {!permissionsReady && !collapsed ? (
          <div className="space-y-2.5 px-2 py-2" aria-hidden>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-8 animate-pulse rounded-md bg-black/[0.04]" />
            ))}
          </div>
        ) : (
          visibleGroups.map(({ group, items }) => {
            const GroupIcon = group.icon;
            const hasActive = items.some((item) => isItemActive(pathname, item));
            // A filter narrows the tree, so every surviving group opens; the
            // active group stays open so the current page is never hidden.
            const expanded = Boolean(query) || hasActive || (openGroups ?? []).includes(group.id);

            if (collapsed) {
              return (
                <div
                  key={group.id}
                  className="mb-1 border-b border-black/[0.04] pb-1 last:border-0"
                >
                  <ul className="space-y-1">
                    {items.map((item) => {
                      const active = isItemActive(pathname, item);
                      const Icon = item.icon;
                      return (
                        <li key={`${group.id}-${item.href}`}>
                          <Link
                            ref={active ? activeItemRef : undefined}
                            href={item.href}
                            title={`${group.label} · ${item.title}`}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'flex h-9 items-center justify-center rounded-lg transition-colors',
                              active
                                ? 'bg-primary text-primary-foreground shadow-soft'
                                : 'text-muted-foreground hover:bg-black/[0.05] hover:text-foreground',
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            }

            return (
              <div key={group.id} className="mb-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={expanded}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold uppercase tracking-wider transition-colors',
                    hasActive
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:bg-black/[0.04] hover:text-foreground',
                  )}
                >
                  <GroupIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1 truncate">{group.label}</span>
                  {!expanded && hasActive && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  )}
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200',
                      expanded ? 'rotate-0' : '-rotate-90',
                    )}
                  />
                </button>

                {expanded && (
                  <ul className="mb-2 mt-0.5 space-y-0.5 pl-2">
                    {items.map((item) => {
                      const active = isItemActive(pathname, item);
                      const Icon = item.icon;
                      return (
                        <li key={`${group.id}-${item.href}`}>
                          <Link
                            ref={active ? activeItemRef : undefined}
                            href={item.href}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-sm transition-colors',
                              active
                                ? 'bg-primary font-semibold text-primary-foreground shadow-soft'
                                : 'font-medium text-muted-foreground hover:bg-black/[0.05] hover:text-foreground',
                            )}
                          >
                            <Icon
                              className={cn(
                                'h-4 w-4 shrink-0',
                                active ? 'text-primary-foreground' : 'text-muted-foreground',
                              )}
                            />
                            <span className="truncate">{item.title}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })
        )}

        {!collapsed && permissionsReady && query && !visibleGroups.length && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            No menu item matches “{filter.trim()}”.
          </p>
        )}
      </nav>

      <div className="shrink-0 border-t border-black/[0.05] p-2.5">
        {collapsed ? (
          <div className="flex flex-col items-center gap-1">
            {effectiveAdmin && (
              <span
                title={`${effectiveAdmin.firstName} ${effectiveAdmin.lastName} · ${effectiveAdmin.email}`}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
              >
                {initials}
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1">
            {effectiveAdmin ? (
              <>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {effectiveAdmin.firstName} {effectiveAdmin.lastName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{effectiveAdmin.email}</p>
                </div>
              </>
            ) : (
              <div className="flex-1" />
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
