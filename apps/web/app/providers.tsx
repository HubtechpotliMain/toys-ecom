'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@repo/ui/theme-provider';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useAuthStore } from '@/lib/auth-store';

/**
 * Restores the in-memory access token from the httpOnly refresh cookie on
 * boot. Without this, a valid session appears logged-out on every full page
 * reload — the access token only ever lived in memory (Zustand, unpersisted).
 * A 401 here just means "no session" (guest) and is expected, not an error.
 */
function AuthBootstrap() {
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    authApi
      .refresh()
      .then((res) => {
        if (res.data) clientAuth.setTokens(res.data);
      })
      .catch(() => {
        /* no valid session — stay logged out */
      })
      .finally(() => {
        useAuthStore.getState().setHasHydrated(true);
      });
  }, []);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <ThemeProvider defaultTheme="light" enableSystem={false} forcedTheme="light">
      <QueryClientProvider client={queryClient}>
        <AuthBootstrap />
        {children}
      </QueryClientProvider>
    </ThemeProvider>
  );
}
