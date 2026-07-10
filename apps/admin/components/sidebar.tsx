'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { cn } from '@repo/ui/utils';
import { navigation, canAccessNavItem } from '@/lib/navigation';
import { getCurrentAdmin, logoutAdmin } from '@/lib/auth';
import { queryKeys } from '@/lib/query-keys';
import { useRouter } from 'next/navigation';

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);

  const { data: admin } = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: getCurrentAdmin,
  });

  const handleLogout = async () => {
    await logoutAdmin();
    router.push('/login');
  };

  return (
    <aside
      className={cn(
        'flex h-screen flex-col border-r bg-card transition-all duration-300',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <div className="flex h-16 items-center justify-between border-b px-4">
        <Link href="/dashboard" className="flex items-center gap-2 overflow-hidden">
          <BrandLogo variant={collapsed ? 'mark' : 'full'} className={collapsed ? 'h-8' : 'h-9'} />
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3">
        {navigation.map((group) => {
          const items = group.items.filter((item) =>
            canAccessNavItem(item, admin?.permissions ?? [], admin?.role),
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
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.title : undefined}
                      className={cn(
                        'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-joy-700 text-white'
                          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                        collapsed && 'justify-center px-2',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span>{item.title}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          );
        })}
      </nav>

      <div className="border-t p-3">
        {!collapsed && admin && (
          <div className="mb-3 px-3">
            <p className="truncate text-sm font-medium">
              {admin.firstName} {admin.lastName}
            </p>
            <p className="truncate text-xs text-muted-foreground">{admin.email}</p>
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
