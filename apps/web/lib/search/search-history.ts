const RECENT_SEARCHES_KEY = 'kj_recent_searches';
const MAX_RECENT_SEARCHES = 10;

export function loadRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

export function saveRecentSearch(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed || typeof window === 'undefined') return loadRecentSearches();
  const recent = loadRecentSearches().filter((r) => r.toLowerCase() !== trimmed.toLowerCase());
  recent.unshift(trimmed);
  const next = recent.slice(0, MAX_RECENT_SEARCHES);
  localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  return next;
}

export function removeRecentSearch(query: string): string[] {
  if (typeof window === 'undefined') return [];
  const next = loadRecentSearches().filter((r) => r !== query);
  localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(RECENT_SEARCHES_KEY);
}
