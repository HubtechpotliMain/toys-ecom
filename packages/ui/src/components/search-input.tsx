'use client';

import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from './input';
import { cn } from '../lib/utils';

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  /**
   * Delay before the committed value is reported upward. The input itself
   * stays fully responsive — only `onChange` is deferred.
   */
  debounceMs?: number;
}

/**
 * Debounced search box.
 *
 * `onChange` used to fire on every keystroke. Callers put that value straight
 * into a TanStack Query key, so typing "privacy policy" created fourteen
 * distinct query keys and fired fourteen uncancelled requests — which is what
 * made the admin crawl while searching. The visible value is now local state
 * (so typing never feels laggy) and the upward callback is debounced, so one
 * search burst produces one query key and one request.
 */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  className,
  debounceMs = 300,
}: SearchInputProps) {
  const [draft, setDraft] = useState(value);
  // Keep the callback in a ref so changing its identity never restarts the
  // debounce timer. Written in an effect rather than during render — refs must
  // not be mutated while rendering.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Adopt external resets (e.g. a "clear filters" button) without clobbering typing.
  const lastReported = useRef(value);
  useEffect(() => {
    if (value !== lastReported.current) {
      lastReported.current = value;
      setDraft(value);
    }
  }, [value]);

  useEffect(() => {
    if (draft === lastReported.current) return;
    const t = setTimeout(() => {
      lastReported.current = draft;
      onChangeRef.current(draft);
    }, debounceMs);
    return () => clearTimeout(t);
  }, [draft, debounceMs]);

  const clear = () => {
    setDraft('');
    lastReported.current = '';
    onChangeRef.current('');
  };

  return (
    <div className={cn('relative max-w-sm', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && draft) {
            e.preventDefault();
            clear();
          }
        }}
        placeholder={placeholder}
        className="pl-9 pr-9"
        type="search"
        aria-label={placeholder}
      />
      {draft ? (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}
