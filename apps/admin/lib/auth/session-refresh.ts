import { getAdminApiBase } from '../api-base';
import { getAdminAccessToken } from '../auth-store';
import { getJwtExpiryMs } from './jwt-expiry';
import { mutatingRequestHeaders, setAuthToken } from './access-token';

/**
 * The one place the admin app renews its access token.
 *
 * Every caller — ordinary requests, uploads, downloads, the background timer,
 * the focus probe — goes through `refreshSession` / `acquireAccessToken`, so
 * there is exactly one refresh in flight per browser, however many requests or
 * tabs want one.
 *
 * The result has THREE outcomes, and keeping them apart is the point:
 *
 *   ok           a fresh access token.
 *   rejected     the server answered 401: the session is revoked or expired.
 *                The only outcome that may sign the admin out.
 *   unavailable  the server could not be reached, timed out or answered 5xx.
 *                The session is untouched; try again later.
 *
 * The earlier client folded the last two together, so a laptop waking before
 * its network was up, a Wi-Fi blip, or the API restarting during a deploy all
 * showed "Your session expired" to an admin whose session was perfectly valid.
 */
export type RefreshResult =
  | { status: 'ok'; token: string }
  | { status: 'rejected' }
  | { status: 'unavailable'; detail: string };

/** Renew ahead of expiry so no request is ever sent with a token about to lapse. */
export const MIN_TOKEN_VALIDITY_MS = 90_000;

const REFRESH_TIMEOUT_MS = 10_000;
/** Pauses before re-trying a refresh that could not reach the server. */
const TRANSIENT_RETRY_DELAYS_MS = [400, 1_500];
/** Never wait on another tab's lock for longer than this. */
const LOCK_WAIT_MS = 12_000;

const LOCK_NAME = 'kj-admin-session-refresh';
const CHANNEL_NAME = 'kj-admin-session';

type ChannelMessage = { type: 'token'; token: string } | { type: 'signed-out' };

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function tokenValidFor(token: string | null | undefined, ms: number): boolean {
  const exp = getJwtExpiryMs(token);
  return exp != null && exp - Date.now() > ms;
}

// ─── Cross-tab coordination ──────────────────────────────────────────────────

let channel: BroadcastChannel | null | undefined;
let signedOutHandler: (() => void) | null = null;

function getChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    channel = null;
    return channel;
  }
  try {
    const opened = new BroadcastChannel(CHANNEL_NAME);
    opened.onmessage = (event: MessageEvent<ChannelMessage>) => {
      const message = event.data;
      if (!message || typeof message !== 'object') return;
      if (message.type === 'token' && typeof message.token === 'string') {
        // Another tab of this browser renewed the session. Adopt its token
        // rather than spending a refresh of our own — but never swap a token
        // for an older one.
        const mine = getJwtExpiryMs(getAdminAccessToken()) ?? 0;
        const theirs = getJwtExpiryMs(message.token) ?? 0;
        if (theirs > mine) setAuthToken(message.token);
      } else if (message.type === 'signed-out') {
        signedOutHandler?.();
      }
    };
    channel = opened;
  } catch {
    channel = null;
  }
  return channel;
}

function publish(message: ChannelMessage): void {
  try {
    getChannel()?.postMessage(message);
  } catch {
    // A closed channel only costs the other tabs one refresh of their own.
  }
}

/** Start listening for other tabs. Safe to call repeatedly. */
export function connectSessionChannel(onSignedOut?: () => void): void {
  if (onSignedOut) signedOutHandler = onSignedOut;
  getChannel();
}

/** Tell this browser's other tabs that the admin signed out here. */
export function announceSignedOut(): void {
  publish({ type: 'signed-out' });
}

/**
 * Run `fn` while holding a browser-wide lock, so two tabs never refresh the
 * same session at the same moment. Without Web Locks (or if another tab holds
 * the lock for too long, e.g. it was frozen mid-request) `fn` simply runs: the
 * server tolerates concurrent refreshes, the lock only avoids wasting them.
 */
async function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks?.request) return fn();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOCK_WAIT_MS);
  let started = false;
  try {
    return await locks.request(LOCK_NAME, { signal: controller.signal }, () => {
      started = true;
      clearTimeout(timer);
      return fn();
    });
  } catch (err) {
    // Only a failure to OBTAIN the lock falls through to running unlocked; an
    // error thrown by `fn` itself must surface unchanged.
    if (started) throw err;
    return fn();
  } finally {
    clearTimeout(timer);
  }
}

// ─── The refresh itself ──────────────────────────────────────────────────────

async function attemptRefresh(): Promise<RefreshResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
  try {
    const url = new URL(`${getAdminApiBase()}/admin/auth/refresh`, window.location.origin);
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...mutatingRequestHeaders() },
      credentials: 'include',
      body: JSON.stringify({}),
      signal: controller.signal,
    });

    // 401 is the server's definitive "this session is over".
    if (res.status === 401) return { status: 'rejected' };
    if (!res.ok) return { status: 'unavailable', detail: `HTTP ${res.status}` };

    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: { tokens?: { accessToken?: string } };
    } | null;
    const token = json?.success ? json.data?.tokens?.accessToken : undefined;
    // A 200 the client cannot read (a proxy error page, a truncated body) says
    // nothing about the session, so it is not treated as a sign-out.
    if (!token) return { status: 'unavailable', detail: 'unreadable refresh response' };
    return { status: 'ok', token };
  } catch (err) {
    const detail = controller.signal.aborted
      ? `timed out after ${REFRESH_TIMEOUT_MS}ms`
      : err instanceof Error
        ? err.message
        : 'network error';
    return { status: 'unavailable', detail };
  } finally {
    clearTimeout(timer);
  }
}

let inflight: Promise<RefreshResult> | null = null;

async function runRefresh(staleToken: string | null): Promise<RefreshResult> {
  return withCrossTabLock(async () => {
    // While this tab waited for the lock, another tab may have renewed the
    // session and broadcast the result. Use it instead of refreshing again.
    const current = getAdminAccessToken();
    if (current && current !== staleToken && tokenValidFor(current, MIN_TOKEN_VALIDITY_MS)) {
      return { status: 'ok', token: current } as const;
    }

    let result = await attemptRefresh();
    for (const delay of TRANSIENT_RETRY_DELAYS_MS) {
      if (result.status !== 'unavailable') break;
      await sleep(delay);
      result = await attemptRefresh();
    }

    if (result.status === 'ok') {
      setAuthToken(result.token);
      publish({ type: 'token', token: result.token });
    } else {
      // Structured, and never the token: enough to answer "why did the session
      // not renew" from a browser console or a support screenshot.
      console.warn('[admin-auth]', {
        event: result.status === 'rejected' ? 'refresh_rejected' : 'refresh_unavailable',
        detail: result.status === 'unavailable' ? result.detail : undefined,
        ts: new Date().toISOString(),
      });
    }
    return result;
  });
}

/**
 * Renew the access token. Concurrent callers in this tab share one request;
 * concurrent tabs take turns and reuse each other's result.
 */
export function refreshSession(): Promise<RefreshResult> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ status: 'unavailable', detail: 'not in a browser' });
  }
  if (!inflight) {
    inflight = runRefresh(getAdminAccessToken()).finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

/**
 * A token good for at least `minValidityMs`, renewing first if needed.
 *
 * This is also session restoration: after a reload or in a new tab there is no
 * token in memory, so the first call here trades the HttpOnly session cookie
 * for one.
 */
export async function acquireAccessToken(
  minValidityMs: number = MIN_TOKEN_VALIDITY_MS,
): Promise<RefreshResult> {
  const token = getAdminAccessToken();
  if (token && tokenValidFor(token, minValidityMs)) return { status: 'ok', token };
  return refreshSession();
}

/** @internal test helper */
export function _resetSessionRefreshForTests(): void {
  inflight = null;
  try {
    channel?.close();
  } catch {
    // already closed
  }
  channel = undefined;
  signedOutHandler = null;
}
