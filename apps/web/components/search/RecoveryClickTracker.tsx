'use client';

import type { MouseEvent, ReactNode } from 'react';
import { trackFirstParty } from '@/lib/analytics/first-party';

/**
 * Records which way out of a dead-end search the shopper took: any link
 * inside that carries `data-recovery="<block>"`. The event holds the block
 * name and the search's id, never the words that were typed.
 */
export function RecoveryClickTracker({ searchId, children }: { searchId?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    // A right-click opens a menu, not the link.
    if (e.button === 2) return;
    const link = (e.target as HTMLElement).closest?.('[data-recovery]');
    const kind = link?.getAttribute('data-recovery');
    if (kind) trackFirstParty('search.recovery_click', { surface: 'search', kind, searchId });
  };
  return (
    // Delegated listener for analytics only; the links inside are the interactive elements.
    <div onClick={onClick} onAuxClick={onClick}>
      {children}
    </div>
  );
}
