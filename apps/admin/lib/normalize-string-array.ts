/**
 * Local copy of `@repo/utils` normalizeStringArray so admin unit tests and the
 * wizard do not require a built packages/utils dist during `tsx --test`.
 * Keep behaviour in sync with packages/utils/src/normalize-string-array.ts.
 */
export function normalizeStringArray(value: unknown): string[] {
  if (value == null) return [];

  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  if (typeof value === 'string') {
    return value
      .split(/[\n,]/)
      .map((item) => item.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  return [];
}
