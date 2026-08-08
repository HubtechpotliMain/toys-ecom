'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';

/**
 * Client-side auth gate for the (account) route group.
 *
 * The account pages used to gate on a server-read `access_token` cookie
 * (lib/auth-server.ts) that nothing in the login/register/refresh flow ever
 * set — every visit redirected straight back to /login regardless of session
 * state. Auth actually lives in the client-side token store (see
 * app/providers.tsx AuthBootstrap + lib/auth-store.ts), so the gate has to
 * live on the client too, and has to wait for boot-time hydration before
 * deciding anyone is logged out.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading, hasHydrated } = useAuth();

  useEffect(() => {
    if (hasHydrated && !isLoading && !isAuthenticated) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [hasHydrated, isLoading, isAuthenticated, pathname, router]);

  if (!hasHydrated || isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading your account...</p>
      </div>
    );
  }

  return <>{children}</>;
}
