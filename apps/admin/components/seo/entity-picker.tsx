'use client';

import { useEffect, useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Input } from '@repo/ui/input';
import { Button } from '@repo/ui/button';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';

export interface SeoEntity {
  id: string;
  type: string;
  name: string;
  slug: string;
  path: string;
  live: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
}

const TYPE_LABEL: Record<string, string> = {
  product: 'Product',
  category: 'Category',
  brand: 'Brand',
  collection: 'Collection',
  blog: 'Blog post',
  page: 'Page',
};

interface EntityPickerProps {
  types: string[];
  type: string;
  onTypeChange: (type: string) => void;
  value: SeoEntity | null;
  onChange: (entity: SeoEntity | null) => void;
}

/**
 * Pick a product, category, brand, collection, blog post or page by typing
 * its name. Replaces the "Entity ID" boxes: nobody knows a database id.
 */
export function EntityPicker({ types, type, onTypeChange, value, onChange }: EntityPickerProps) {
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const fieldId = useId();

  // Search a moment after typing stops, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, isFetching, isError } = useQuery({
    queryKey: queryKeys.seo.entities(type, term),
    queryFn: async () => ((await seoApi.searchEntities(type, term)).data ?? []) as SeoEntity[],
    enabled: !value,
    staleTime: 30_000,
  });

  const label = TYPE_LABEL[type] ?? type;

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <label htmlFor={`${fieldId}-type`} className="text-sm font-medium">What kind of page</label>
        <select
          id={`${fieldId}-type`}
          value={type}
          onChange={(e) => {
            onTypeChange(e.target.value);
            onChange(null);
            setText('');
          }}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {types.map((t) => (
            <option key={t} value={t}>{TYPE_LABEL[t] ?? t}</option>
          ))}
        </select>
      </div>

      {value ? (
        <div className="flex items-start justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{value.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {value.path}
              {value.live ? '' : ' · not live'}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => onChange(null)}>Change</Button>
        </div>
      ) : (
        <div className="grid gap-1.5">
          <label htmlFor={`${fieldId}-search`} className="text-sm font-medium">Find the {label.toLowerCase()}</label>
          <Input
            id={`${fieldId}-search`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Type part of the ${label.toLowerCase()} name`}
            autoComplete="off"
          />
          <div className={cn('rounded-md border', isFetching && 'opacity-60')}>
            {isError ? (
              <p className="px-3 py-2 text-sm text-red-700">Search failed. Try again.</p>
            ) : !data ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">Searching…</p>
            ) : data.length === 0 ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">
                {term ? `No ${label.toLowerCase()} matches "${term}".` : `No ${label.toLowerCase()} found.`}
              </p>
            ) : (
              <ul className="max-h-64 divide-y overflow-y-auto">
                {data.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => onChange(e)}
                      className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                    >
                      <span className="text-sm font-medium">{e.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {e.path}
                        {e.live ? '' : ' · not live'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!term && data?.length ? <p className="text-xs text-muted-foreground">Showing recent entries. Type to search.</p> : null}
        </div>
      )}
    </div>
  );
}
