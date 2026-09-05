import type { Request } from 'express';
import {
  APP_VERSION_HEADER,
  AUTH_TRANSPORT_HEADER,
  AUTH_TRANSPORTS,
  CLIENT_PLATFORM_HEADER,
  CLIENT_PLATFORMS,
  DEVICE_ID_HEADER,
  type AuthTransport,
  type ClientPlatform,
} from '@repo/types';

export type { AuthTransport, ClientPlatform } from '@repo/types';

/**
 * Everything a token-issuing call needs to know about the device asking.
 *
 * `transport` is the only field with a behavioural effect, and it can only
 * *reduce* what the server hands out (bearer ⇒ no cookies). `platform`,
 * `appVersion` and `deviceFingerprint` are attribution/display data for the
 * session list, order channel and analytics — never inputs to any guard.
 */
export interface SessionMeta {
  ip?: string;
  userAgent?: string;
  deviceFingerprint?: string;
  transport?: AuthTransport;
  platform?: ClientPlatform;
  appVersion?: string;
}

const TRANSPORT_SET = new Set<string>(AUTH_TRANSPORTS);
const PLATFORM_SET = new Set<string>(CLIENT_PLATFORMS);

function header(req: Request, name: string): string | undefined {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : undefined;
}

/**
 * Absent or unrecognised ⇒ `cookie`, which is byte-for-byte today's behaviour
 * for the storefront proxy and the admin panel. Only an explicit `bearer`
 * opts a session out of cookies.
 */
export function resolveAuthTransport(req: Request): AuthTransport {
  const value = header(req, AUTH_TRANSPORT_HEADER);
  return value && TRANSPORT_SET.has(value) ? (value as AuthTransport) : 'cookie';
}

export function resolveClientPlatform(req: Request): ClientPlatform | undefined {
  const value = header(req, CLIENT_PLATFORM_HEADER);
  return value && PLATFORM_SET.has(value) ? (value as ClientPlatform) : undefined;
}

const APP_VERSION_RE = /^[0-9A-Za-z.+_-]{1,32}$/;

export function resolveAppVersion(req: Request): string | undefined {
  const raw = req.headers[APP_VERSION_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && APP_VERSION_RE.test(value) ? value : undefined;
}

const DEVICE_ID_RE = /^[0-9A-Za-z._:-]{8,128}$/;

export function resolveDeviceId(req: Request): string | undefined {
  const raw = req.headers[DEVICE_ID_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && DEVICE_ID_RE.test(value) ? value : undefined;
}

/** One call site for controllers: everything issuance needs from the request. */
export function sessionMetaFromRequest(req: Request, ip?: string): SessionMeta {
  return {
    ip,
    userAgent: req.headers['user-agent'],
    deviceFingerprint: resolveDeviceId(req),
    transport: resolveAuthTransport(req),
    platform: resolveClientPlatform(req),
    appVersion: resolveAppVersion(req),
  };
}
