'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  User,
  Package,
  MapPin,
  Heart,
  LayoutDashboard,
  Shield,
  LogOut,
  Bell,
  Settings,
  RotateCcw,
  Gift,
  LifeBuoy,
  Star,
} from 'lucide-react';
import { Button } from '@repo/ui/button';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useAuth } from '@/hooks/use-auth';

const NAV_ITEMS = [
  { href: '/account', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/account/orders', label: 'Orders', icon: Package },
  { href: '/account/returns', label: 'Returns', icon: RotateCcw },
  { href: '/account/notifications', label: 'Notifications', icon: Bell },
  { href: '/account/reviews', label: 'My reviews', icon: Star },
  { href: '/account/loyalty', label: 'Loyalty', icon: Gift },
  { href: '/account/profile', label: 'Profile', icon: User },
  { href: '/account/security', label: 'Security', icon: Shield },
  { href: '/account/addresses', label: 'Addresses', icon: MapPin },
  { href: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { href: '/account/support', label: 'Support', icon: LifeBuoy },
  { href: '/account/settings', label: 'Settings', icon: Settings },
];

interface AccountNavProps {
  currentPath: string;
}

export function AccountNav({ currentPath }: AccountNavProps) {
  const router = useRouter();
  const { token } = useAuth();

  const handleLogout = async () => {
    try {
      if (token) await authApi.logout(token);
    } finally {
      clientAuth.clearTokens();
      router.push('/login');
      router.refresh();
    }
  };

  return (
    <nav className="flex flex-col gap-2">
      <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
        {NAV_ITEMS.map((item) => {
        const isActive = item.exact
          ? currentPath === item.href
          : currentPath.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
      </div>
      <Button variant="outline" className="mt-2 justify-start gap-2" onClick={handleLogout}>
        <LogOut className="h-4 w-4" />
        Sign out
      </Button>
    </nav>
  );
}
