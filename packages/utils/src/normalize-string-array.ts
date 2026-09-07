/**
 * Coerce API/DB JSON values that are *semantically* string arrays into a
 * real `string[]` at the boundary.
 *
 * Prisma/Drizzle JSONB columns are typed as `string[]` in TypeScript but can
 * hold legacy strings, objects, or null at runtime. Callers that then do
 * `value.join(...)` crash with "join is not a function".
 *
 * Contract:
 * - array → string items only (non-strings dropped)
 * - comma-/newline-separated string → split + trim
 * - null / undefined / other → `[]`
 *
 * Does not invent data from arbitrary objects (e.g. `{}` → `[]`) so corruption
 * surfaces as empty rather than a crash; log at the call site when needed.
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
