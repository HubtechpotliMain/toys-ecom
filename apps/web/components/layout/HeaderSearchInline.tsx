'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { EmptyState } from '@/components/search/overlay/EmptyState';
import { NoResults } from '@/components/search/overlay/NoResults';
import { SearchResults } from '@/components/search/overlay/SearchResults';
import { getSearchItemId, useSearchSuggestions } from '@/hooks/use-search-suggestions';
import { SEARCH_INPUT_PLACEHOLDER } from '@/lib/search/search-constants';
import { VoiceSearchButton } from '@/components/search/voice/VoiceSearchButton';
import { cn } from '@/lib/utils';
import { useSearchOverlay } from '@/stores/search-overlay-store';

/**
 * Desktop header search — a REAL input with its suggestions anchored directly
 * beneath it, the way Flipkart/Amazon do it.
 *
 * It replaces a button that opened a centred modal dialog. Typing a query used
 * to mean: click → the page dims → a separate panel takes over the screen →
 * you type → you dismiss it to get back. The search field is the site's primary
 * discovery entry point; making it a doorway to somewhere else made every
 * search feel like leaving the page you were on.
 *
 * Mobile keeps the full-screen overlay (see HeaderSearch + SearchOverlay) —
 * on a phone a takeover IS the native pattern, and there is no room for a
 * dropdown. Both surfaces share useSearchSuggestions() so their behaviour
 * (debounce, race-guard, keyboard traversal, history) cannot drift.
 */
export function HeaderSearchInline({ className }: { className?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const s = useSearchSuggestions({ active: false, productLimit: 5 });

  // On a results page the field shows that search (Flipkart/Amazon) so it can
  // be refined in place: displayed while closed, adopted as the real query on
  // focus. Once open, the field shows exactly what the shopper typed.
  const currentQuery = useSearchOverlay((st) => st.currentQuery);
  // The results query the shopper explicitly cleared with ✕ — not shown again
  // until they are on a different search.
  const [clearedFor, setClearedFor] = useState<string | null>(null);
  // Mirrors clearedFor for the focus handler, which runs in the same tick as
  // the ✕ click — before the state update has re-rendered.
  const clearedRef = useRef<string | null>(null);
  const shownCurrent = clearedFor === currentQuery ? '' : currentQuery;
  const displayValue = isOpen ? s.query : s.query || shownCurrent;

  const close = useCallback(() => setIsOpen(false), []);

  const openPanel = useCallback(() => {
    // Pull in anything searched since the panel was last shown (another tab,
    // the /search page) so "Recent" is never stale.
    s.refreshRecents();
    // Focusing a field that shows the current results' query makes it real,
    // with its suggestions, instead of an empty box.
    if (!isOpen && !s.query && shownCurrent && clearedRef.current !== currentQuery) s.handleQueryChange(shownCurrent);
    setIsOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.refreshRecents, s.query, isOpen, shownCurrent, currentQuery]);

  const dismissAndBlur = useCallback(() => {
    setIsOpen(false);
    inputRef.current?.blur();
  }, []);

  // Click-away. `mousedown` rather than `click` so the panel closes on press
  // — with `click`, a mousedown inside a result followed by mouseup elsewhere
  // left the panel open over a page that had already navigated.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [isOpen]);

  // Ctrl/Cmd-K focuses THIS field instead of opening the modal, so the keyboard
  // shortcut and the mouse lead to the same place on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        // This whole header row is `hidden lg:block`, so below lg the input is
        // still mounted but invisible — focusing it would swallow the shortcut
        // and show nothing. `offsetParent === null` is the cheap, layout-true
        // test for that; below lg the overlay's own handler takes the shortcut.
        if (!inputRef.current || inputRef.current.offsetParent === null) return;
        e.preventDefault();
        inputRef.current.focus();
        openPanel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPanel]);

  const handleKeyDown = s.makeKeyDownHandler(dismissAndBlur);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Enter with an active suggestion is handled by handleKeyDown, which
    // preventDefault()s before the form ever submits; this is the plain
    // "search for exactly what I typed" path.
    s.submitFreeText(dismissAndBlur);
  };

  const showPanel = isOpen;

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <form role="search" onSubmit={onSubmit} className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-mp-text-tertiary"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          onChange={(e) => {
            s.handleQueryChange(e.target.value);
            openPanel();
          }}
          onFocus={openPanel}
          onKeyDown={handleKeyDown}
          placeholder={SEARCH_INPUT_PLACEHOLDER}
          aria-label="Search toys, brands, characters and more"
          aria-expanded={showPanel}
          aria-controls={showPanel ? listboxId : undefined}
          aria-activedescendant={showPanel && s.activeId ? s.activeId : undefined}
          aria-autocomplete="list"
          role="combobox"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className={cn(
            // h-11 matches the rest of the header's control heights.
            'h-11 w-full rounded-mp-sm border border-mp-border bg-mp-surface-base pl-11 pr-11',
            'text-mp-lg text-mp-text-primary placeholder:text-mp-text-tertiary',
            'transition-[border-color,box-shadow] duration-mp-instant',
            'hover:border-mp-border-strong',
            'focus:border-mp-brand-primary focus:outline-none focus:ring-2 focus:ring-mp-brand-primary',
          )}
        />
        {displayValue ? (
          <button
            type="button"
            onClick={() => {
              clearedRef.current = currentQuery;
              setClearedFor(currentQuery);
              s.handleQueryChange('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-mp-xs text-mp-text-tertiary transition-colors hover:bg-mp-surface-muted hover:text-mp-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          // The microphone takes the place of the clear button while the box is empty.
          <VoiceSearchButton
            onResult={(text) => s.submitText(text, dismissAndBlur)}
            className="absolute right-1 top-1/2 h-9 w-9 -translate-y-1/2"
          />
        )}
      </form>

      <p className="sr-only" role="status" aria-live="polite">
        {showPanel ? s.statusMessage : ''}
      </p>
      {showPanel ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className={cn(
            // Anchored to the field's left edge; at least wide enough for the
            // searches | products columns, never wider than the window.
            'absolute left-0 top-[calc(100%+6px)] z-dropdown w-[min(max(100%,660px),calc(100vw-2rem))]',
            'max-h-[min(70vh,560px)] overflow-y-auto overscroll-contain',
            'rounded-mp-sm border border-mp-border bg-mp-surface-base shadow-md',
            s.hasQuery ? 'p-2' : 'p-4',
          )}
        >
          {!s.hasQuery ? (
            <EmptyState
              trending={s.trending}
              recentSearches={s.recentSearches}
              recentlyViewed={s.recentlyViewed}
              activeId={s.activeId}
              onSelectQuery={s.selectQuery}
              onRecentChange={s.setRecentSearches}
              onNavigate={close}
              getItemId={getSearchItemId}
            />
          ) : null}

          {s.showResults ? (
            <SearchResults
              groups={s.resultGroups}
              activeId={s.activeId}
              onSelect={(item) => {
                s.commitResultNavigation(item);
                close();
              }}
              isLoading={s.isLoading}
              correctedQuery={s.results?.correctedQuery}
              typed={s.trimmedQuery}
              layout="desktop"
            />
          ) : null}

          {s.showNoResults ? (
            <NoResults
              query={s.trimmedQuery}
              trending={s.trending}
              activeId={s.activeId}
              onSelectQuery={s.selectQuery}
              getItemId={getSearchItemId}
              failed={s.failed}
              onNavigate={close}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
