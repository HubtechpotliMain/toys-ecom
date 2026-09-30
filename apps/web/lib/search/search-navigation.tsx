'use client';

import { createContext, useContext } from 'react';

/**
 * How a search surface's links must enter the history stack.
 *
 * The mobile overlay pushes a history entry when it opens, so the hardware
 * Back button closes it instead of navigating the page underneath. That entry
 * has to go somewhere when the shopper taps a result. Popping it
 * (`history.back()`) and letting <Link> push at the same time is a race the
 * pop wins: the traversal is applied after the push, so the shopper lands back
 * on the page they searched from — the product page "doesn't open".
 *
 * Replacing the overlay's entry with the destination instead is race-free and
 * leaves a correct stack: [listing, product], so Back returns to the listing.
 *
 * The desktop inline dropdown pushes no entry, so it keeps the default push.
 */
const SearchLinkReplaceContext = createContext(false);

export const SearchLinkReplaceProvider = SearchLinkReplaceContext.Provider;

/** `true` when this surface's links must replace the current history entry. */
export function useSearchLinkReplace() {
  return useContext(SearchLinkReplaceContext);
}
