'use client';

import { useCallback, useEffect, useId, useRef } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@repo/ui/dialog';
import { SearchInput } from '@/components/search/overlay/SearchInput';
import { EmptyState } from '@/components/search/overlay/EmptyState';
import { NoResults } from '@/components/search/overlay/NoResults';
import { SearchResults } from '@/components/search/overlay/SearchResults';
import { getSearchItemId, useSearchSuggestions } from '@/hooks/use-search-suggestions';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { SearchLinkReplaceProvider } from '@/lib/search/search-navigation';
import { useVisualViewportHeight } from '@/hooks/use-visual-viewport-height';
import { cn } from '@/lib/utils';

/**
 * Full-screen search takeover.
 *
 * This is the MOBILE surface (and the tablet one). Desktop uses
 * HeaderSearchInline — an input with the same suggestions anchored directly
 * under the header field — because on a wide viewport a modal that dims the
 * page to let you type a query is a detour, not a feature. All the actual
 * search behaviour lives in useSearchSuggestions() and is shared by both.
 */
export function SearchOverlay() {
  const { isOpen, close, open } = useSearchOverlay();
  // Tracks whether *this* overlay session pushed the history entry below, so
  // closeOverlay() knows whether to consume it (history.back()) or there's
  // nothing to consume (e.g. already popped by the user's own Back tap).
  const pushedStateRef = useRef(false);

  // The overlay is plain client state (`isOpen`), invisible to the browser's
  // history stack. Without this, tapping the mobile/hardware Back button
  // doesn't close the overlay at all — it navigates the page underneath,
  // leaving the full-screen overlay stuck on top of a now-mismatched page
  // (reads as "the whole site is blocked"). Pushing a history entry on open
  // makes Back close the overlay first, like every native app sheet/modal.
  useEffect(() => {
    if (!isOpen) return;
    window.history.pushState({ searchOverlay: true }, '');
    pushedStateRef.current = true;
    const onPopState = () => {
      pushedStateRef.current = false;
      close();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Use this (not the raw store `close`) for every user-initiated close —
  // X/backdrop/Escape/selecting a result — so the pushed history entry from
  // above is consumed via history.back() instead of left dangling (which would
  // otherwise make the *next* Back press on the underlying page a no-op).
  const closeOverlay = useCallback(() => {
    if (pushedStateRef.current) {
      pushedStateRef.current = false;
      window.history.back();
    } else {
      close();
    }
  }, [close]);

  /**
   * Closing *because the shopper is navigating somewhere*.
   *
   * This must NOT call history.back(). The result's <Link> (or router.replace
   * for the Enter key) replaces the overlay's own history entry with the
   * destination, so the entry is consumed by the navigation itself. The old
   * code popped it here as well, and the queued traversal was applied after
   * the push — the shopper was thrown straight back to the page they searched
   * from, which on mobile read as "tapping a product does nothing".
   */
  const closeForNavigation = useCallback(() => {
    pushedStateRef.current = false;
    close();
  }, [close]);

  // Ctrl/Cmd-K below lg only. At lg and above HeaderSearchInline claims the
  // shortcut and focuses the header field instead, so the two never both fire.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!((e.metaKey || e.ctrlKey) && e.key === 'k')) return;
      if (window.matchMedia('(min-width: 1024px)').matches) return;
      e.preventDefault();
      open();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Phones: suggestions lead, so fewer product shortcuts than the desktop panel.
  const s = useSearchSuggestions({ active: isOpen, productLimit: 3, compact: true });
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const viewportHeight = useVisualViewportHeight(isOpen);
  const initialQuery = useSearchOverlay((st) => st.initialQuery);

  // Opened from a results page: start from that search, not a blank box.
  // Declared after useSearchSuggestions so it runs after the hook's reset.
  useEffect(() => {
    if (isOpen && initialQuery) s.handleQueryChange(initialQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  // Escape dismisses (pop the pushed entry); Enter navigates (replace it).
  const handleKeyDown = s.makeKeyDownHandler(closeOverlay, {
    onNavigate: closeForNavigation,
    replaceHistory: true,
  });

  return (
    <SearchLinkReplaceProvider value>
      <Dialog open={isOpen} onOpenChange={(next) => !next && closeOverlay()}>
        <DialogContent
          aria-modal="true"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          // Height follows the visible viewport, so the list ends above the
          // on-screen keyboard instead of underneath it (iOS keeps 100dvh
          // at full height while the keyboard is up).
          style={viewportHeight ? { height: viewportHeight, maxHeight: viewportHeight } : undefined}
          className={cn(
            // A screen of its own, not a box over the page: no dimmed page
            // peeking through, no rounded card, no second header.
            'fixed inset-x-0 top-0 flex h-[100dvh] max-h-[100dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden',
            'rounded-none border-0 bg-mp-surface-base p-0 pt-[env(safe-area-inset-top)] shadow-none',
            'left-0 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0',
            'data-[state=open]:duration-150 data-[state=closed]:duration-100 motion-reduce:!animate-none',
            '!zoom-in-100 !zoom-out-100',
            '[&>button.absolute]:hidden',
          )}
        >
          <DialogTitle className="sr-only">Search Khilona Junction</DialogTitle>

          <SearchInput
            ref={inputRef}
            value={s.query}
            onChange={s.handleQueryChange}
            onKeyDown={handleKeyDown}
            onClear={() => s.handleQueryChange('')}
            onBack={closeOverlay}
            onSubmit={() => s.submitFreeText(closeOverlay, { onNavigate: closeForNavigation, replaceHistory: true })}
            onVoice={(text) => s.submitText(text, closeOverlay, { onNavigate: closeForNavigation, replaceHistory: true })}
            listboxId={listboxId}
            activeDescendant={s.activeId}
            expanded
          />
          <p className="sr-only" role="status" aria-live="polite">
            {s.statusMessage}
          </p>

          <div
            id={listboxId}
            // The only scroller on screen: the page behind is locked by the
            // dialog, and overscroll never chains to it.
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 [-webkit-overflow-scrolling:touch]"
            role="listbox"
            aria-label="Search suggestions"
            // Dragging the list on a phone dismisses the keyboard, the way
            // native search screens behave, so more suggestions are visible.
            onTouchMove={() => {
              if (document.activeElement === inputRef.current) inputRef.current?.blur();
            }}
          >
            {!s.hasQuery ? (
              <div className="px-3 pt-2">
              <EmptyState
                trending={s.trending}
                recentSearches={s.recentSearches}
                recentlyViewed={s.recentlyViewed}
                activeId={s.activeId}
                onSelectQuery={s.selectQuery}
                onRecentChange={s.setRecentSearches}
                onNavigate={closeForNavigation}
                getItemId={getSearchItemId}
              />
              </div>
            ) : null}

            {s.showResults ? (
              <SearchResults
                groups={s.resultGroups}
                activeId={s.activeId}
                onSelect={(item) => {
                  s.commitResultNavigation(item);
                  closeForNavigation();
                }}
                isLoading={s.isLoading}
                correctedQuery={s.results?.correctedQuery}
                typed={s.trimmedQuery}
                onFill={(text) => {
                  s.selectQuery(`${text} `);
                  inputRef.current?.focus();
                }}
                layout="mobile"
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
                onNavigate={closeForNavigation}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </SearchLinkReplaceProvider>
  );
}
