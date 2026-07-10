'use client';

import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MiniCartHeaderProps {
  itemCount: number;
  onClose: () => void;
}

export function MiniCartHeader({ itemCount, onClose }: MiniCartHeaderProps) {
  return (
    <div className="shrink-0 border-b border-border/40 px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-surface-ink">Shopping Bag</h2>
          <p className="text-sm text-muted-foreground">
            {itemCount === 0 ? 'No items yet' : `${itemCount} item${itemCount === 1 ? '' : 's'}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close shopping bag"
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-full',
            'text-muted-foreground transition-colors duration-swift hover:bg-surface-mist hover:text-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
          )}
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
