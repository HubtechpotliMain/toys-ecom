'use client';

import { Undo2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { CartItem } from '@repo/types';

interface CartUndoToastProps {
  item: CartItem | null;
  onUndo: () => void;
}

export function CartUndoToast({ item, onUndo }: CartUndoToastProps) {
  if (!item) return null;

  return (
    <div
      className="fixed bottom-20 left-1/2 z-50 flex w-[min(100%-2rem,24rem)] -translate-x-1/2 items-center justify-between gap-3 rounded-friendly border bg-background px-4 py-3 shadow-floating lg:bottom-6"
      role="status"
      aria-live="polite"
    >
      <span className="truncate text-sm">Removed {item.product.name}</span>
      <Button type="button" size="sm" variant="outline" className="shrink-0 gap-1" onClick={onUndo}>
        <Undo2 className="h-3.5 w-3.5" />
        Undo
      </Button>
    </div>
  );
}
