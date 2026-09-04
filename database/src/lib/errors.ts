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

/**
 * Structured view of a Postgres error, whichever wrapper it arrived in.
 *
 * Callers use this to turn a constraint failure into a message an operator can
 * act on ("that slug is taken", "the selected brand no longer exists") without
 * ever forwarding the driver's own message — which carries the full SQL text
 * and bound parameters.
 */
export interface PgErrorInfo {
  code: string;
  constraint?: string;
  column?: string;
  table?: string;
  detail?: string;
}

export function describePgError(error: unknown): PgErrorInfo | null {
  const code = pgErrorCode(error);
  if (!code) return null;
  const raw = (() => {
    if (typeof error !== 'object' || error === null) return null;
    if ('code' in error) return error as Record<string, unknown>;
    const cause = (error as { cause?: unknown }).cause;
    return typeof cause === 'object' && cause !== null ? (cause as Record<string, unknown>) : null;
  })();
  const str = (key: string) => {
    const v = raw?.[key];
    return typeof v === 'string' && v ? v : undefined;
  };
  return {
    code,
    constraint: str('constraint_name') ?? str('constraint'),
    column: str('column_name') ?? str('column'),
    table: str('table_name') ?? str('table'),
    detail: str('detail'),
  };
}

/** 22P02 — e.g. an empty string bound to a uuid/numeric column. */
export function isInvalidTextRepresentation(error: unknown): boolean {
  return pgErrorCode(error) === '22P02';
}

/** 23502 — NOT NULL violated. */
export function isNotNullViolation(error: unknown): boolean {
  return pgErrorCode(error) === '23502';
}
