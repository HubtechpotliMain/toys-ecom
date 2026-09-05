import type { ApiResponse } from '@repo/types';

export type ApiErrorKind =
  | 'network' // request never reached the API (offline, DNS, TLS)
  | 'timeout'
  | 'aborted'
  | 'http' // API answered with success:false
  | 'parse';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

/**
 * The single error shape every hook and screen sees. `code` is the API's
 * `error.code` (VALIDATION_ERROR, UNAUTHORIZED, RATE_LIMITED, …) when known.
 * `userMessage` is safe to show; `message` may be technical.
 */
export class ApiClientError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly code: string | undefined;
  readonly details: ApiErrorDetail[];
  readonly retryAfterMs: number | undefined;
  readonly path: string;

  constructor(input: {
    kind: ApiErrorKind;
    message: string;
    status?: number;
    code?: string;
    details?: ApiErrorDetail[];
    retryAfterMs?: number;
    path: string;
  }) {
    super(input.message);
    this.name = 'ApiClientError';
    this.kind = input.kind;
    this.status = input.status ?? 0;
    this.code = input.code;
    this.details = input.details ?? [];
    this.retryAfterMs = input.retryAfterMs;
    this.path = input.path;
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isForbidden() {
    return this.status === 403;
  }

  get isNotFound() {
    return this.status === 404;
  }

  get isRateLimited() {
    return this.status === 429;
  }

  get isServerError() {
    return this.status >= 500;
  }

  get isOffline() {
    return this.kind === 'network' || this.kind === 'timeout';
  }

  /** Copy a shopper can act on. Never the raw backend message for 5xx. */
  get userMessage(): string {
    if (this.kind === 'network') return "You're offline or the connection dropped. Check your network and try again.";
    if (this.kind === 'timeout') return 'That took too long. Please try again.';
    if (this.kind === 'aborted') return 'Request cancelled.';
    if (this.status === 429) return 'Too many requests right now. Please wait a moment and try again.';
    if (this.status >= 500) return 'Something went wrong on our side. Please try again in a moment.';
    if (this.status === 401) return 'Please sign in to continue.';
    if (this.status === 403) return "You don't have access to that.";
    if (this.status === 404) return "We couldn't find that.";
    return describe(this.message, this.details);
  }

  static fromResponse(path: string, status: number, body: ApiResponse<unknown> | null, retryAfter?: string | null) {
    const error = body?.error ?? null;
    const retryAfterMs = retryAfter ? Number(retryAfter) * 1000 : undefined;
    return new ApiClientError({
      kind: 'http',
      status,
      code: error?.code ?? undefined,
      message: error?.message ?? `Request failed with status ${status}`,
      details: (error?.details as ApiErrorDetail[] | undefined) ?? [],
      retryAfterMs: Number.isFinite(retryAfterMs) ? retryAfterMs : undefined,
      path,
    });
  }
}

/**
 * The API's exception filter collapses field errors into "Validation failed"
 * and moves the real cause into `details` — fold them back in for the user.
 */
function describe(message: string, details: ApiErrorDetail[]): string {
  if (!details.length) return message;
  const parts = details
    .map((d) => (d.field && d.field !== 'general' ? `${humanize(d.field)}: ${d.message}` : d.message))
    .filter(Boolean);
  return parts.length ? `${message} — ${parts.join('; ')}` : message;
}

function humanize(field: string) {
  return field.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}

export function isApiClientError(err: unknown): err is ApiClientError {
  return err instanceof ApiClientError;
}

export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiClientError(err)) return err.userMessage;
  if (err instanceof Error && err.message) return fallback;
  return fallback;
}
