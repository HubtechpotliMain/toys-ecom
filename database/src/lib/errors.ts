export class DatabaseError extends Error {
  readonly code?: string;
  readonly dbCause?: unknown;

  constructor(message: string, code?: string, dbCause?: unknown) {
    super(message);
    this.name = 'DatabaseError';
    this.code = code;
    this.dbCause = dbCause;
  }
}

/**
 * Reads the Postgres error `code` off a caught exception, checking both
 * shapes drizzle-orm can throw: the raw driver error (`error.code`, all
 * drizzle-orm versions) and, from drizzle-orm 0.44+, a `DrizzleQueryError`
 * wrapper that moves the original driver error to `error.cause` instead.
 * Without this, isUniqueViolation/isForeignKeyViolation/isCheckViolation
 * would silently stop matching on 0.44+ and every constraint violation
 * app-wide would fall through to a generic 500 instead of the specific
 * "already exists" / "referenced record not found" response.
 */
function pgErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  const cause = (error as { cause?: unknown }).cause;
  if (typeof cause === 'object' && cause !== null && 'code' in cause && typeof (cause as { code?: unknown }).code === 'string') {
    return (cause as { code: string }).code;
  }
  return undefined;
}

export function isUniqueViolation(error: unknown): boolean {
  return pgErrorCode(error) === '23505';
}

export function isForeignKeyViolation(error: unknown): boolean {
  return pgErrorCode(error) === '23503';
}

export function isCheckViolation(error: unknown): boolean {
  return pgErrorCode(error) === '23514';
}

export function wrapDatabaseError(error: unknown, context: string): DatabaseError {
  if (error instanceof DatabaseError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new DatabaseError(`${context}: ${message}`, pgErrorCode(error), error);
}
