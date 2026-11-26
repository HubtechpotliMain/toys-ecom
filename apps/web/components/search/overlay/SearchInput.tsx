'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { SEARCH_INPUT_PLACEHOLDER } from '@/lib/search/search-constants';
import { VoiceSearchButton } from '@/components/search/voice/VoiceSearchButton';
import { cn } from '@/lib/utils';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onClear: () => void;
  /** Back arrow — leaves search mode the way the system Back button does. */
  onBack?: () => void;
  /** Enter on the phone keyboard's "Search" key when nothing is highlighted. */
  onSubmit?: () => void;
  /** A spoken search. The microphone is shown only when this is given and the browser can listen. */
  onVoice?: (text: string) => void;
  /** Combobox wiring: the listbox this input controls and its highlighted option. */
  listboxId?: string;
  activeDescendant?: string | null;
  expanded?: boolean;
}

/**
 * Search-mode header for phones: ← back · input · clear.
 *
 * `type="text"` with `inputMode="search"`, not `type="search"`: browsers draw
 * their own ✕ inside search inputs, which sat next to ours — two clear
 * buttons. The keyboard still shows a "Search" key via `enterKeyHint`.
 */
export const SearchInput = forwardRef<HTMLInputElement | null, SearchInputProps>(function SearchInput(
  { value, onChange, onKeyDown, onClear, onBack, onSubmit, onVoice, listboxId, activeDescendant, expanded },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement, []);

  useEffect(() => {
    // One frame after mount so iOS treats it as part of the opening tap and
    // raises the keyboard.
    const t = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(t);
  }, []);

  return (
    <div className="flex items-center gap-1 border-b border-mp-border bg-mp-surface-base px-2 py-2">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label="Close search"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-mp-text-primary hover:bg-mp-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </button>
      ) : null}
      <form
        role="search"
        className="relative min-w-0 flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
      >
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-mp-text-tertiary"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={SEARCH_INPUT_PLACEHOLDER}
          aria-label="Search toys, brands and categories"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded ?? false}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendant ?? undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={200}
          className={cn(
            // 16px text: anything smaller makes iOS Safari zoom the page on focus.
            'h-11 w-full rounded-full border border-mp-border bg-mp-surface-muted pl-10 pr-11 text-base text-mp-text-primary',
            'placeholder:text-mp-text-tertiary focus:border-mp-brand-primary focus:bg-mp-surface-base focus:outline-none focus:ring-2 focus:ring-mp-brand-primary',
          )}
        />
        {value ? (
          <button
            type="button"
            onClick={() => {
              onClear();
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-mp-text-tertiary hover:bg-mp-surface-muted hover:text-mp-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
          >
            <X className="h-[18px] w-[18px]" aria-hidden />
          </button>
        ) : null}
      </form>
      {onVoice ? <VoiceSearchButton onResult={onVoice} /> : null}
    </div>
  );
});
