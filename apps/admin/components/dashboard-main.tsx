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
        'mx-auto w-full min-w-0 px-6 py-6 xl:px-8',
        // Wide desktops get the extra columns; the cap keeps line lengths and
        // table rows readable instead of stretching to 2560px.
        wizard ? 'max-w-none' : 'max-w-[1600px]',
      )}
    >
      {children}
    </div>
  );
}
