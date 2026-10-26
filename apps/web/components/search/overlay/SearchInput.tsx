'use client';

import { useRef, useEffect } from 'react';
import { Search, X, Mic } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { SEARCH_INPUT_PLACEHOLDER } from '@/lib/search/search-constants';
import { headerEaseOut, headerMotion } from '@/lib/header-motion';
import { cn } from '@/lib/utils';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onClear: () => void;
  /** Combobox wiring: the listbox this input controls and its highlighted option. */
  listboxId?: string;
  activeDescendant?: string | null;
  expanded?: boolean;
}

export function SearchInput({ value, onChange, onKeyDown, onClear, listboxId, activeDescendant, expanded }: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const t = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);

  return (
    <div className="border-b border-mp-border px-mp-9 pb-mp-9 pt-mp-9">
      <motion.div
        initial={reducedMotion ? false : { opacity: 0.9 }}
        animate={{ opacity: 1 }}
        transition={{ duration: headerMotion.swift, ease: headerEaseOut }}
        className="relative"
      >
        <Search
          className="pointer-events-none absolute left-mp-9 top-1/2 h-4 w-4 -translate-y-1/2 text-mp-text-tertiary"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={SEARCH_INPUT_PLACEHOLDER}
          aria-label="Search products, brands, and collections"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded ?? false}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendant ?? undefined}
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className={cn(
            'h-11 w-full rounded-mp-sm border border-mp-border bg-mp-surface-base pl-mp-11 pr-24',
            'text-mp-xl text-mp-text-primary placeholder:text-mp-text-tertiary',
            'transition-[border-color,box-shadow] duration-mp-instant',
            'focus:border-mp-brand-primary focus:outline-none focus:ring-2 focus:ring-mp-brand-primary',
          )}
        />
        <div className="absolute right-mp-4 top-1/2 flex -translate-y-1/2 items-center gap-mp-2">
          {value ? (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear search"
              className="flex h-8 w-8 items-center justify-center rounded-mp-xs text-mp-text-tertiary transition-colors hover:bg-mp-surface-muted hover:text-mp-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            disabled
            aria-label="Voice search — coming soon"
            title="Voice search — coming soon"
            className="flex h-8 w-8 items-center justify-center rounded-mp-xs text-mp-text-tertiary/50"
          >
            <Mic className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
