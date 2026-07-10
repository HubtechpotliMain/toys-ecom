'use client';

import { memo } from 'react';
import { cn } from '@/lib/utils';

interface WishlistBadgeProps {
  visible: boolean;
  className?: string;
}

export const WishlistBadge = memo(function WishlistBadge({ visible, className }: WishlistBadgeProps) {
  if (!visible) return null;

  return (
    <span
      className={cn(
        'absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-ember-500 ring-2 ring-surface-cloud',
        className,
      )}
      aria-hidden
    />
  );
});
