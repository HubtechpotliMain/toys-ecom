'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User, Package, LogOut, Settings } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@repo/ui/dropdown-menu';
import { Button } from '@repo/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { logoutAction } from '@/app/actions/auth';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';

interface ProfileMenuProps {
  variant?: 'default' | 'header';
}

export function ProfileMenu({ variant = 'default' }: ProfileMenuProps) {
  const { isAuthenticated, user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const label = isAuthenticated ? user?.firstName || 'Account' : 'Login';

  const handleLogout = async () => {
    await logoutAction();
    queryClient.clear();
    router.push('/');
    router.refresh();
  };

  const triggerClassName = cn(
    variant === 'header' &&
      'h-11 gap-2 rounded-full px-2 transition-[box-shadow,transform] duration-swift hover:-translate-y-0.5 hover:ring-2 hover:ring-joy-500/25 focus-visible:ring-joy-500',
  );

  // Signed-in users get a real menu (account/orders/settings/sign out); the
  // label, not just an icon, because an unlabeled glyph reads as ambiguous
  // next to the other labeled header actions (Track Order, Support, Cart).
  const triggerContent =
    variant === 'header' ? (
      <>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-mist text-surface-ink-muted">
          <User className="h-5 w-5" strokeWidth={1.75} />
        </span>
        {/* Truncated so a long first name never pushes the header's
            fixed-height row into wrapping. */}
        <span className="max-w-[6rem] truncate text-mp-sm font-semibold text-mp-text-primary">
          {label}
        </span>
      </>
    ) : (
      <User className="h-5 w-5" />
    );

  // Signed OUT there is exactly one destination, so the control is a plain
  // link straight to /login. A dropdown holding a single "Sign in" item made
  // signing in a two-click affair for no benefit.
  if (!isAuthenticated) {
    return (
      <Button
        asChild
        variant="ghost"
        size={variant === 'header' ? 'default' : 'icon'}
        className={triggerClassName}
      >
        <Link href="/login" aria-label="Sign in to your account">
          {triggerContent}
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={variant === 'header' ? 'default' : 'icon'}
          aria-label={`Account menu — signed in as ${label}`}
          className={triggerClassName}
        >
          {triggerContent}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link href="/account">
            <User className="mr-2 h-4 w-4" /> My Account
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account/orders">
            <Package className="mr-2 h-4 w-4" /> Orders
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account/settings">
            <Settings className="mr-2 h-4 w-4" /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
