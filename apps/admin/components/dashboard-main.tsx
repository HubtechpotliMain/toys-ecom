'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@repo/ui/utils';

function isProductWizardPath(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === '/products/new') return true;
  // /products/[id] edit wizard — exclude list-only and nested non-wizard if any
  if (/^\/products\/[^/]+$/.test(pathname)) return true;
  return false;
}

export function DashboardMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const wizard = isProductWizardPath(pathname);

  return (
    <div
      className={cn(
        'mx-auto w-full min-w-0 p-6 lg:p-8',
        wizard ? 'max-w-none' : 'container max-w-7xl',
      )}
    >
      {children}
    </div>
  );
}
