'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, ChevronLeft, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { cn } from '@repo/ui/utils';
import { navigation, canAccessNavItem } from '@/lib/navigation';
import { getCurrentAdmin, logoutAdmin } from '@/lib/auth';
import { queryKeys } from '@/lib/query-keys';
import { useAdminAuthStore } from '@/lib/auth-store';
import { isAuthFailure } from '@/lib/api-client';
import { sessionManager } from '@/lib/session-manager';
import { unsavedWorkRegistry } from '@/lib/unsaved-work';
import { useAdminShell } from '@/lib/admin-shell-context';

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { collapsed, toggleCollapsed } = useAdminShell();
  const cachedProfile = useAdminAuthStore((s) => s.profile);
  const profileHydrated = useAdminAuthStore((s) => s.profileHydrated);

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
  const permissions = effectiveAdmin?.permissions ?? [];
  const role = effectiveAdmin?.role;

  const handleLogout = async () => {
    if (unsavedWorkRegistry.hasDirty()) {
      const ok = window.confirm('Are you sure you want to sign out?\n\nYou may have unsaved changes.');
      if (!ok) return;
    }
    await logoutAdmin();
    sessionManager.reset();
    router.push('/login');
  };

  return (
    <aside
      className={cn(
        'm-3 flex h-[calc(100vh-1.5rem)] flex-col rounded-[10px] bg-[var(--admin-sidebar-bg,#FFFBEA)] shadow-soft transition-all duration-300',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <div className="flex h-16 items-center justify-between px-4">
        <Link href="/dashboard" className="flex items-center gap-2 overflow-hidden">
          <BrandLogo variant={collapsed ? 'mark' : 'full'} className={collapsed ? 'h-8' : 'h-9'} />
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => toggleCollapsed()}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-3">
        {!permissionsReady && !collapsed ? (
          <div className="space-y-3 px-3 py-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-8 animate-pulse rounded-md bg-black/[0.04]" />
            ))}
          </div>
        ) : (
          navigation.map((group) => {
            const items = group.items.filter((item) =>
              !permissionsReady
                ? !item.permission
                : canAccessNavItem(item, permissions, role),
            );
            if (!items.length) return null;
            return (
              <div key={group.label} className="mb-4">
                {!collapsed && (
                  <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </p>
                )}
                <ul className="space-y-1">
                  {items.map((item) => {
                    const isActive =
                      pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;
                    return (
                      <li key={`${group.label}-${item.href}`}>
                        <Link
                          href={item.href}
                          title={collapsed ? item.title : undefined}
                          className={cn(
                            'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:bg-black/[0.04] hover:text-foreground',
                            collapsed && 'justify-center px-2',
                          )}
                        >
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isActive ? 'text-primary-foreground' : 'text-muted-foreground',
                            )}
                          />
                          {!collapsed && <span>{item.title}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </nav>

      <div className="px-3 pb-3">
        {!collapsed && effectiveAdmin && (
          <div className="mb-3 px-3">
            <p className="truncate text-sm font-medium">
              {effectiveAdmin.firstName} {effectiveAdmin.lastName}
            </p>
            <p className="truncate text-xs text-muted-foreground">{effectiveAdmin.email}</p>
          </div>
        )}
        <Button
          variant="ghost"
          className={cn('w-full justify-start gap-3', collapsed && 'justify-center px-2')}
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && <span>Logout</span>}
        </Button>
      </div>
    </aside>
  );
}
