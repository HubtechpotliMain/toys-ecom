'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Gift,
  Heart,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  Settings,
  Shield,
  Star,
  User,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

/**
 * Grouped the way a shopper thinks about their account, not the way the
 * routes happen to be filed: what I bought, what I earned, who I am, where
 * to get help. The flat twelve-item list this replaced read as an admin
 * console sidebar.
 *
 * Desktop only. Below `lg` the /account overview *is* the navigation — it
 * carries the same groups as tappable rows — and sub-pages drill down with a
 * back link plus the bottom-nav Account tab. Squeezing this list into a
 * horizontally-scrolling pill strip above every mobile sub-page (what used
 * to happen) hid most destinations off-screen and stacked a second,
 * competing navigation on top of the bottom nav.
 */
const GROUPS: Array<{ title: string | null; items: NavItem[] }> = [
  {
    title: null,
    items: [{ href: '/account', label: 'Overview', icon: LayoutGrid, exact: true }],
  },
  {
    title: 'Shopping',
    items: [
      { href: '/account/orders', label: 'Orders', icon: Package },
      { href: '/account/returns', label: 'Returns', icon: RotateCcw },
      { href: '/account/wishlist', label: 'Wishlist', icon: Heart },
      { href: '/account/addresses', label: 'Addresses', icon: MapPin },
    ],
  },
  {
    title: 'Rewards',
    items: [
      { href: '/account/loyalty', label: 'Loyalty & offers', icon: Gift },
      { href: '/account/reviews', label: 'My reviews', icon: Star },
    ],
  },
  {
    title: 'Account',
    items: [
      { href: '/account/profile', label: 'Profile', icon: User },
      { href: '/account/notifications', label: 'Notifications', icon: Bell },
      { href: '/account/security', label: 'Security', icon: Shield },
      { href: '/account/settings', label: 'Settings', icon: Settings },
    ],
  },
  {
    title: 'Support',
    items: [{ href: '/account/support', label: 'Help & support', icon: LifeBuoy }],
  },
];

export function AccountSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await import('@/app/actions/auth').then((m) => m.logoutAction());
    router.push('/login');
    router.refresh();
  };

  return (
    <nav aria-label="Account" className="sticky top-6 flex flex-col gap-5">
      {GROUPS.map((group, gi) => (
        <div key={group.title ?? `g${gi}`}>
          {group.title && (
            <p className="mb-1.5 px-3 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {group.title}
            </p>
          )}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      // The active state is a yellow rule and a weight
                      // change, not a filled yellow block — the brand colour
                      // stays reserved for actions the customer takes.
                      'relative flex min-h-[2.5rem] items-center gap-2.5 rounded-lg py-2 pl-3 pr-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500',
                      isActive
                        ? 'bg-spark-500/12 font-semibold text-foreground'
                        : 'font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {isActive && (
                      <span
                        className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-spark-500"
                        aria-hidden
                      />
                    )}
                    <Icon className="h-[1.0625rem] w-[1.0625rem] shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <button
        type="button"
        onClick={handleLogout}
        className="mt-1 flex min-h-[2.5rem] items-center gap-2.5 rounded-lg border border-border/70 py-2 pl-3 pr-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
      >
        <LogOut className="h-[1.0625rem] w-[1.0625rem] shrink-0" aria-hidden />
        Sign out
      </button>
    </nav>
  );
}
