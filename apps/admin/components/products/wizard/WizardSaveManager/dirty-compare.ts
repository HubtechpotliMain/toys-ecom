/** Field-level dirty compare for wizard forms — avoid dirty when value unchanged. */

export function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a == null || b == null) return a === b;
  if (typeof a !== typeof b) return false;

  if (typeof a === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Apply a field update only when the value actually changed.
 * Returns true if dirty should be marked.
 */
export function applyIfChanged<T>(
  prev: T,
  next: T,
  set: (v: T) => void,
): boolean {
  if (valuesEqual(prev, next)) return false;
  set(next);
  return true;
}
