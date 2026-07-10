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
}

export function SearchInput({ value, onChange, onKeyDown, onClear }: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const t = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);

  return (
    <div className="border-b border-border/40 px-4 pb-4 pt-4 sm:px-6 sm:pt-6">
      <motion.div
        initial={reducedMotion ? false : { opacity: 0.9, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: headerMotion.swift + 0.05, ease: headerEaseOut }}
        className="relative"
      >
        <Search
          className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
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
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className={cn(
            'h-14 w-full rounded-full border border-border/50 bg-surface-snow pl-14 pr-24',
            'text-base text-foreground shadow-soft placeholder:text-muted-foreground',
            'transition-[border-color,box-shadow] duration-swift',
            'focus:border-joy-500 focus:outline-none focus:ring-2 focus:ring-joy-500/30 focus:shadow-lift',
          )}
        />
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {value ? (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear search"
              className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-mist hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            disabled
            aria-label="Voice search — coming soon"
            title="Voice search — coming soon"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground/50"
          >
            <Mic className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
