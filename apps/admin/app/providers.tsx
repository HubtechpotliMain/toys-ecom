'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@repo/ui/theme-provider';
import { getQueryClient } from '@/lib/query-client';
import { useEffect } from 'react';
import { hydrateAuthFromStorage } from '@/lib/api-client';
import { AdminShellProvider } from '@/lib/admin-shell-context';

export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  useEffect(() => {
    hydrateAuthFromStorage();
  }, []);
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AdminShellProvider>{children}</AdminShellProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
