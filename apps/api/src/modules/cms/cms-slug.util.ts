import { ConflictException } from '@nestjs/common';
import { slugify } from '@repo/utils';

/**
 * Deterministic slug allocation for CMS entities.
 *
 * The page engine used to append `Date.now()` to every auto-generated slug so
 * that repeated "Create page" clicks could never collide. That traded a
 * transient 409 for permanently unreadable, un-SEO-able URLs like
 * `new-page-1786936473154`. Slugs are now derived from the title and
 * disambiguated with a short numeric suffix only when something already owns
 * the base — `about`, then `about-2`, then `about-3`.
 */

/** Postgres unique-violation SQLSTATE. */
const UNIQUE_VIOLATION = '23505';

export function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (code === UNIQUE_VIOLATION) return true;
  const cause = (err as { cause?: unknown }).cause;
  return Boolean(cause) && isUniqueViolation(cause);
}

/**
 * Run a write and translate a raw Postgres unique violation into a 409 the
 * admin UI can act on. Without this a duplicate slug surfaced as an unhandled
 * 500 and the editor could only say "something went wrong".
 */
export async function withSlugConflict<T>(
  fn: () => Promise<T>,
  message = 'That URL slug is already in use. Choose a different one.',
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictException(message);
    throw err;
  }
}

/** Normalize a user-supplied or title-derived slug. Never returns an empty string. */
export function normalizeSlug(input: string | null | undefined, fallback = 'untitled'): string {
  const base = slugify(String(input ?? '').trim());
  return base || fallback;
}

/**
 * Find a free slug near `desired`.
 *
 * `isTaken` must answer for the entity's own uniqueness scope (excluding the
 * row being updated, so re-saving a page keeps its own slug).
 */
export async function allocateSlug(
  desired: string,
  isTaken: (candidate: string) => Promise<boolean>,
  options: { fallback?: string; maxAttempts?: number } = {},
): Promise<string> {
  const { fallback = 'untitled', maxAttempts = 50 } = options;
  const base = normalizeSlug(desired, fallback);

  if (!(await isTaken(base))) return base;

  for (let n = 2; n <= maxAttempts; n += 1) {
    const candidate = `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }

  throw new ConflictException(
    `Could not find a free URL slug based on "${base}". Set one manually.`,
  );
}
