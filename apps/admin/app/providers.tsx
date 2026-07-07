'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@repo/ui/theme-provider';
import { getQueryClient } from '@/lib/query-client';

export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  );
}
