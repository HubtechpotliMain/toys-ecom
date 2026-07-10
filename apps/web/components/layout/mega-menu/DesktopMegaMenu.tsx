'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { StationDirectoryPanel } from '@/components/layout/mega-menu/StationDirectoryPanel';
import { catalogApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { Brand } from '@/lib/api-types';
import { cn } from '@/lib/utils';

interface DesktopMegaMenuProps {
  brands?: Brand[];
}

export function DesktopMegaMenu({ brands: brandsProp }: DesktopMegaMenuProps) {
  const [open, setOpen] = useState(false);

  const { data: brandsFetched = [] } = useQuery({
    queryKey: queryKeys.brands,
    queryFn: async () => (await catalogApi.getBrands()).data ?? [],
    enabled: !brandsProp,
    staleTime: 60_000,
  });

  const brands = brandsProp ?? brandsFetched;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          className={cn(
            'group relative inline-flex min-h-11 items-center gap-1 px-1 py-2',
            'text-sm font-medium text-surface-ink-muted',
            'transition-colors duration-swift ease-delight',
            'hover:text-joy-700',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
            open && 'text-joy-700',
          )}
        >
          Explore
          <ChevronDown
            className={cn('h-4 w-4 transition-transform duration-swift', open && 'rotate-180')}
            aria-hidden
          />
          <span
            aria-hidden
            className={cn(
              'absolute bottom-1.5 left-1 right-1 h-0.5 origin-left rounded-full bg-joy-500',
              'transition-transform duration-swift ease-delight',
              open ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100',
            )}
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="center"
        sideOffset={12}
        collisionPadding={24}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className={cn(
          'z-popover w-[min(100vw-2rem,1400px)] border-0 bg-transparent p-0 shadow-none',
          'data-[state=open]:animate-in data-[state=closed]:animate-out',
          'data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0',
          'data-[state=open]:slide-in-from-top-3 data-[state=closed]:slide-out-to-top-1',
          'data-[state=open]:duration-[250ms] data-[state=closed]:duration-150',
          '!zoom-in-0 !zoom-out-0',
        )}
      >
        <AnimatePresence>
          {open ? <StationDirectoryPanel brands={brands} onClose={() => setOpen(false)} /> : null}
        </AnimatePresence>
      </PopoverContent>
    </Popover>
  );
}
