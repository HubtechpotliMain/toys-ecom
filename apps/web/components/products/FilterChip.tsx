'use client';

import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FilterChipProps {
  label: string;
  onRemove: () => void;
}

export function FilterChip({ label, onRemove }: FilterChipProps) {
  return (
    <div className="inline-flex items-center gap-1 rounded-mp-sm bg-surface-mist px-2 py-0.5 text-mp-sm text-surface-ink">
      <span>{label}</span>
      <button
        type="button"
        onClick={onRemove}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onRemove();
          }
        }}
        className="hover:bg-surface-ink-muted/20 focus-visible:ring-spark-500 rounded-full p-0.5 focus-visible:outline-none focus-visible:ring-2"
        aria-label={`Remove ${label} filter`}
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
