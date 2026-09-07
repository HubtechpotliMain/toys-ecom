'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';

export type ChipOption = { id: string; label: string };

function asIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === 'string' && id.length > 0);
}

export function ChipMultiSelect({
  options,
  value,
  onChange,
  suggestedIds,
  onCreate,
  createLabel = '+ Add Collection',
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const safeOptions = Array.isArray(options) ? options : [];
  const safeValue = asIdList(value);
  const selected = new Set(safeValue);
  const available = safeOptions.filter((o) => !selected.has(o.id));
  const suggested = asIdList(suggestedIds)
    .map((id) => safeOptions.find((o) => o.id === id))
    .filter((o): o is ChipOption => o != null && !selected.has(o.id));

  const toggle = (id: string) => {
    if (selected.has(id)) onChange(safeValue.filter((x) => x !== id));
    else onChange([...safeValue, id]);
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        {safeOptions
          .filter((o) => selected.has(o.id))
          .map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => toggle(o.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-medium"
            >
              {o.label}
              <X className="h-3 w-3 opacity-60" />
            </button>
          ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={() => setPickerOpen((v) => !v)}
        >
          {createLabel.startsWith('+') ? createLabel : `+ ${createLabel}`}
        </Button>
        {onCreate ? (
          <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={onCreate}>
            Create new
          </Button>
        ) : null}
      </div>

      {pickerOpen ? (
        <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-3">
          {suggested.length ? (
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Suggested
              </p>
              <div className="flex flex-wrap gap-2">
                {suggested.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      toggle(o.id);
                    }}
                    className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  >
                    + {o.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            {available
              .filter((o) => !asIdList(suggestedIds).includes(o.id))
              .slice(0, 40)
              .map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => toggle(o.id)}
                  className="rounded-full border border-border px-2.5 py-1 text-xs hover:bg-background"
                >
                  {o.label}
                </button>
              ))}
            {!available.length ? (
              <p className="text-xs text-muted-foreground">All collections selected.</p>
            ) : null}
          </div>
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setPickerOpen(false)}>
            Done
          </Button>
        </div>
      ) : null}
    </div>
  );
}
