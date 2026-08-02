'use client';

import { Star, X } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';

export type ChipOption = { id: string; label: string };

export function ChipMultiSelect({
  options,
  value,
  onChange,
  suggestedIds,
  favoriteIds,
  onToggleFavorite,
  onCreate,
  createLabel = '+ Create',
  className,
}: {
  options: ChipOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  suggestedIds?: string[];
  favoriteIds?: string[];
  onToggleFavorite?: (id: string) => void;
  onCreate?: () => void;
  createLabel?: string;
  className?: string;
}) {
  const selected = new Set(value);
  const suggested = (suggestedIds ?? []).filter((id) => !selected.has(id));

  const toggle = (id: string) => {
    if (selected.has(id)) onChange(value.filter((x) => x !== id));
    else onChange([...value, id]);
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap gap-2">
        {options
          .filter((o) => selected.has(o.id))
          .map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => toggle(o.id)}
              className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium"
            >
              ✓ {o.label}
              <X className="h-3 w-3 opacity-60" />
            </button>
          ))}
      </div>
      {suggested.length ? (
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Suggested
          </p>
          <div className="flex flex-wrap gap-2">
            {suggested.map((id) => {
              const o = options.find((x) => x.id === id);
              if (!o) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggle(id)}
                  className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
                >
                  + {o.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2 border-t border-border pt-2">
        {options
          .filter((o) => !selected.has(o.id) && !(suggestedIds ?? []).includes(o.id))
          .slice(0, 24)
          .map((o) => (
            <span key={o.id} className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => toggle(o.id)}
                className="rounded-full border border-border px-2.5 py-1 text-xs hover:bg-muted/60"
              >
                {o.label}
              </button>
              {onToggleFavorite ? (
                <button
                  type="button"
                  className="p-0.5 text-muted-foreground hover:text-amber-500"
                  aria-label="Favorite"
                  onClick={() => onToggleFavorite(o.id)}
                >
                  <Star
                    className={cn('h-3 w-3', favoriteIds?.includes(o.id) && 'fill-amber-400 text-amber-500')}
                  />
                </button>
              ) : null}
            </span>
          ))}
        {onCreate ? (
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={onCreate}>
            {createLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
