'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

interface HeaderNavLinkProps {
  href: string;
  label: string;
}

export function HeaderNavLink({ href, label }: HeaderNavLinkProps) {
  const pathname = usePathname();
  const isActive = pathname === href || (href !== '/' && pathname.startsWith(href));

  return (
    <Link
      href={href}
      className={cn(
        'group relative inline-flex min-h-11 items-center px-1 py-2',
        'text-sm font-medium text-surface-ink-muted',
        'transition-colors duration-swift ease-delight',
        'hover:text-joy-700',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
        isActive && 'text-joy-700',
      )}
    >
      {label}
      <span
        aria-hidden
        className={cn(
          'absolute bottom-1.5 left-1 right-1 h-0.5 origin-left rounded-full bg-joy-500',
          'transition-transform duration-swift ease-delight',
          isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100',
        )}
      />
    </Link>
  );
}
