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
import { ThemeToggle } from '@repo/ui/theme-toggle';
import { useAuth } from '@/hooks/use-auth';
import { logoutAction } from '@/app/actions/auth';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';

interface ProfileMenuProps {
  variant?: 'default' | 'header';
}

export function ProfileMenu({ variant = 'default' }: ProfileMenuProps) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const handleLogout = async () => {
    await logoutAction();
    queryClient.clear();
    router.push('/');
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Account menu"
          className={cn(
            variant === 'header' &&
              'h-11 w-11 rounded-full p-0 transition-[box-shadow,transform] duration-swift hover:-translate-y-0.5 hover:ring-2 hover:ring-joy-500/25 focus-visible:ring-joy-500',
          )}
        >
          {variant === 'header' ? (
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-mist text-surface-ink-muted">
              <User className="h-5 w-5" strokeWidth={1.75} />
            </span>
          ) : (
            <User className="h-5 w-5" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {isAuthenticated ? (
          <>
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
          </>
        ) : (
          <DropdownMenuItem asChild>
            <Link href="/login">Sign in</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-sm text-muted-foreground">Theme</span>
          <ThemeToggle />
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
