'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { LoadingRows } from '@/components/common/LoadingRows';

/**
 * Client-side auth gate for the (account) route group.
 *
 * Auth state comes from the `me` TanStack Query (hooks/use-auth.ts), which is
 * a client-side cache — it does NOT automatically refresh just because a
 * Server Action set new auth cookies. Any OTP-verify call site MUST
 * invalidate `queryKeys.me` before navigating here (see LoginForm.tsx,
 * CheckoutAuthInline.tsx), or this gate will read the pre-login
 * isAuthenticated === false result and bounce a freshly-signed-in user
 * straight back to /login. `hasHydrated` exists so we don't redirect during
 * the query's initial loading state on first mount, before it's had a chance
 * to resolve either way.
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
      <div className="min-h-[40vh]">
        <LoadingRows rows={3} />
      </div>
    );
  }

  return <>{children}</>;
}
