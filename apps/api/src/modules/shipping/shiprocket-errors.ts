import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Error taxonomy for every Shiprocket interaction.
 *
 * The point is to separate "the request was wrong and will stay wrong" from
 * "Shiprocket was briefly unavailable". Only the latter is safe to retry, and
 * only the former is worth putting in front of an admin as something to fix.
 */
export type ShiprocketErrorCode =
  | 'SHIPROCKET_NOT_CONFIGURED'
  | 'SHIPROCKET_AUTH_ERROR'
  | 'SHIPROCKET_PICKUP_LOCATION_ERROR'
  | 'SHIPROCKET_VALIDATION_ERROR'
  | 'SHIPROCKET_SERVICEABILITY_ERROR'
  | 'SHIPROCKET_ORDER_CREATE_ERROR'
  | 'SHIPROCKET_SHIPMENT_CREATE_ERROR'
  | 'SHIPROCKET_AWB_ERROR'
  | 'SHIPROCKET_LABEL_ERROR'
  | 'SHIPROCKET_RATE_LIMIT'
  | 'SHIPROCKET_TIMEOUT'
  | 'SHIPROCKET_NETWORK_ERROR'
  | 'SHIPROCKET_UPSTREAM_ERROR';

/** Codes whose cause is transient — the same request may succeed later. */
const RETRYABLE: ReadonlySet<ShiprocketErrorCode> = new Set([
  'SHIPROCKET_RATE_LIMIT',
  'SHIPROCKET_TIMEOUT',
  'SHIPROCKET_NETWORK_ERROR',
  'SHIPROCKET_UPSTREAM_ERROR',
]);

export interface ShiprocketErrorOptions {
  /** Admin-facing sentence. Never contains credentials, tokens or raw payloads. */
  message: string;
  /** Verbatim provider message, for logs and the admin detail line. */
  providerMessage?: string;
  httpStatus?: number;
  /** Structured extras the admin UI renders (e.g. available pickup locations). */
  details?: Record<string, unknown>;
}

/**
 * Every failure crossing the Shiprocket boundary becomes one of these, so the
 * admin UI can branch on `code` instead of pattern-matching English, and the
 * retry policy can branch on `retryable` instead of guessing from a status.
 */
export class ShiprocketException extends HttpException {
  readonly code: ShiprocketErrorCode;
  readonly providerMessage?: string;
  readonly retryable: boolean;
  readonly details: Record<string, unknown>;

  constructor(code: ShiprocketErrorCode, opts: ShiprocketErrorOptions) {
    super(
      {
        statusCode: opts.httpStatus ?? defaultStatus(code),
        code,
        message: opts.message,
        // `meta` is what HttpExceptionFilter forwards to the client verbatim,
        // so the admin UI can read the candidate list instead of parsing prose.
        meta: {
          providerMessage: opts.providerMessage,
          retryable: RETRYABLE.has(code),
          ...opts.details,
        },
      },
      opts.httpStatus ?? defaultStatus(code),
    );
    this.code = code;
    this.providerMessage = opts.providerMessage;
    this.retryable = RETRYABLE.has(code);
    this.details = opts.details ?? {};
  }
}

function defaultStatus(code: ShiprocketErrorCode): number {
  switch (code) {
    case 'SHIPROCKET_RATE_LIMIT':
      return HttpStatus.TOO_MANY_REQUESTS;
    case 'SHIPROCKET_TIMEOUT':
      return HttpStatus.GATEWAY_TIMEOUT;
    case 'SHIPROCKET_NETWORK_ERROR':
    case 'SHIPROCKET_UPSTREAM_ERROR':
      return HttpStatus.BAD_GATEWAY;
    case 'SHIPROCKET_AUTH_ERROR':
    case 'SHIPROCKET_NOT_CONFIGURED':
    case 'SHIPROCKET_PICKUP_LOCATION_ERROR':
      // A misconfiguration on OUR side, surfaced to an admin who can fix it.
      return HttpStatus.UNPROCESSABLE_ENTITY;
    default:
      return HttpStatus.BAD_REQUEST;
  }
}

/**
 * Raised when the pickup location we would send is not one the Shiprocket
 * account actually has. Carries the full candidate list so the admin can read
 * the correct nickname straight off the error instead of logging into
 * Shiprocket to find it.
 */
export class ShiprocketPickupLocationException extends ShiprocketException {
  constructor(args: {
    configured: string | null;
    available: string[];
    source: string;
    providerMessage?: string;
  }) {
    const available = args.available.length
      ? args.available.map((n) => `"${n}"`).join(', ')
      : 'none — the Shiprocket account has no active pickup address';
    super('SHIPROCKET_PICKUP_LOCATION_ERROR', {
      message: args.configured
        ? `Shiprocket pickup location "${args.configured}" does not match any pickup address in the Shiprocket account. Available: ${available}.`
        : `No Shiprocket pickup location is configured. Set SHIPROCKET_PICKUP_LOCATION to one of: ${available}.`,
      providerMessage: args.providerMessage,
      details: {
        configuredPickupLocation: args.configured,
        availablePickupLocations: args.available,
        resolvedFrom: args.source,
      },
    });
  }
}

/**
 * Classifies a provider message string into the taxonomy.
 *
 * Shiprocket answers a rejected order with HTTP 422 and a prose `message`, so
 * the message text is the only signal available for telling a pickup-location
 * problem apart from, say, an invalid pincode.
 */
export function classifyProviderMessage(
  message: string,
  fallback: ShiprocketErrorCode,
): ShiprocketErrorCode {
  const m = message.toLowerCase();
  if (m.includes('pickup location')) return 'SHIPROCKET_PICKUP_LOCATION_ERROR';
  if (m.includes('token') || m.includes('unauthor') || m.includes('invalid credential')) {
    return 'SHIPROCKET_AUTH_ERROR';
  }
  if (m.includes('serviceab') || m.includes('not serviceable')) return 'SHIPROCKET_SERVICEABILITY_ERROR';
  if (m.includes('awb')) return 'SHIPROCKET_AWB_ERROR';
  if (m.includes('label')) return 'SHIPROCKET_LABEL_ERROR';
  if (m.includes('required') || m.includes('invalid') || m.includes('valid')) {
    return 'SHIPROCKET_VALIDATION_ERROR';
  }
  return fallback;
}
