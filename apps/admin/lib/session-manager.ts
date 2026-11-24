'use client';

import { useSyncExternalStore } from 'react';
import { clearAuthToken } from './api-client';
import { announceSignedOut, refreshSession } from './auth/session-refresh';
import { getQueryClient } from './query-client';
import { unsavedWorkRegistry } from './unsaved-work';
import { currentAdminReturnPath } from './auth/safe-redirect';

export type SessionStatus = 'healthy' | 'expiring' | 'expired';

export type ExtendPhase = 'idle' | 'refreshing' | 'extended' | 'failed';

export interface SessionSnapshot {
  status: SessionStatus;
  returnTo: string;
  secondsLeft: number | null;
  extendPhase: ExtendPhase;
  toastMessage: string | null;
  /** Bumped so React subscribers re-render even when fields are equal. */
  revision: number;
}

type Listener = () => void;

const WARN_DISMISS_KEY = 'admin_session_warn_dismissed_exp';

let state: SessionSnapshot = {
  status: 'healthy',
  returnTo: '/dashboard',
  secondsLeft: null,
  extendPhase: 'idle',
  toastMessage: null,
  revision: 0,
};

const listeners = new Set<Listener>();
let expiredLatched = false;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  state = { ...state, revision: state.revision + 1 };
  listeners.forEach((l) => l());
}

function setState(patch: Partial<SessionSnapshot>) {
  state = { ...state, ...patch };
  emit();
}

function clearQueryCache() {
  try {
    const qc = getQueryClient();
    void qc.cancelQueries();
    qc.clear();
  } catch {
    // QueryClient may be unavailable during SSR bootstrap
  }
}

function showToast(message: string, ms = 5_000) {
  if (toastTimer) clearTimeout(toastTimer);
  setState({ toastMessage: message });
  toastTimer = setTimeout(() => {
    setState({ toastMessage: null });
    toastTimer = null;
  }, ms);
}

function readDismissedExp(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(WARN_DISMISS_KEY);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function writeDismissedExp(expMs: number | null) {
  if (typeof window === 'undefined') return;
  if (expMs == null) sessionStorage.removeItem(WARN_DISMISS_KEY);
  else sessionStorage.setItem(WARN_DISMISS_KEY, String(expMs));
}

export const sessionManager = {
  getSnapshot(): SessionSnapshot {
    return state;
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  getReturnTo(): string {
    return state.returnTo || '/dashboard';
  },

  isExpired(): boolean {
    return state.status === 'expired' || expiredLatched;
  },

  /** Soft Stage 1 warn — non-blocking. */
  warnExpiring(opts?: { secondsLeft?: number; expMs?: number | null }): void {
    if (expiredLatched || state.status === 'expired') return;
    const dismissed = readDismissedExp();
    if (opts?.expMs != null && dismissed != null && dismissed === opts.expMs) return;
    setState({
      status: 'expiring',
      secondsLeft: opts?.secondsLeft ?? null,
      extendPhase: 'idle',
    });
  },

  dismissWarn(expMs?: number | null): void {
    if (state.status !== 'expiring') return;
    writeDismissedExp(expMs ?? null);
    setState({ status: 'healthy', secondsLeft: null, extendPhase: 'idle' });
  },

  /**
   * Hard expiry — idempotent. Cancels RQ, clears cache + tokens, shows Session Expired UI.
   */
  forceExpired(opts?: { reason?: string; returnTo?: string; toast?: boolean }): void {
    if (expiredLatched) return;
    expiredLatched = true;

    const returnTo = opts?.returnTo ?? currentAdminReturnPath();
    clearQueryCache();
    clearAuthToken();
    writeDismissedExp(null);

    setState({
      status: 'expired',
      returnTo,
      secondsLeft: null,
      extendPhase: 'idle',
    });

    if (opts?.toast !== false) {
      showToast('Your session expired. Please sign in again.');
    }

    void opts?.reason;
  },

  async extendSession(): Promise<boolean> {
    if (expiredLatched || state.status === 'expired') return false;
    setState({ extendPhase: 'refreshing' });
    const result = await refreshSession();
    if (result.status === 'ok') {
      writeDismissedExp(null);
      setState({ status: 'healthy', extendPhase: 'extended', secondsLeft: null });
      setTimeout(() => {
        if (state.extendPhase === 'extended') setState({ extendPhase: 'idle' });
      }, 2_000);
      return true;
    }
    setState({ extendPhase: 'failed' });
    // Only the server refusing the session ends it. If the server simply could
    // not be reached, the admin stays signed in and can try again.
    if (result.status === 'rejected') this.forceExpired({ reason: 'extend_rejected' });
    return false;
  },

  /**
   * Intentional sign-out from Stage 1 banner.
   * Returns `'needs_confirm'` when dirty forms exist; `'signed_out'` when done.
   */
  async requestSignOut(opts?: { confirmed?: boolean }): Promise<'needs_confirm' | 'signed_out'> {
    if (!opts?.confirmed && unsavedWorkRegistry.hasDirty()) {
      return 'needs_confirm';
    }
    try {
      const { logoutAdmin } = await import('./auth');
      await logoutAdmin();
    } catch {
      clearAuthToken();
      clearQueryCache();
    }
    announceSignedOut();
    expiredLatched = false;
    writeDismissedExp(null);
    setState({
      status: 'healthy',
      returnTo: '/dashboard',
      secondsLeft: null,
      extendPhase: 'idle',
      toastMessage: null,
    });
    if (typeof window !== 'undefined') {
      window.location.assign('/login');
    }
    return 'signed_out';
  },

  /** After successful login — clear latch and toast. */
  reset(): void {
    expiredLatched = false;
    writeDismissedExp(null);
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    setState({
      status: 'healthy',
      returnTo: '/dashboard',
      secondsLeft: null,
      extendPhase: 'idle',
      toastMessage: null,
    });
  },

  clearToast(): void {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    setState({ toastMessage: null });
  },

  /** Test helpers */
  _resetForTests(): void {
    expiredLatched = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = null;
    state = {
      status: 'healthy',
      returnTo: '/dashboard',
      secondsLeft: null,
      extendPhase: 'idle',
      toastMessage: null,
      revision: 0,
    };
  },
};

export function useSessionManager(): SessionSnapshot {
  return useSyncExternalStore(
    sessionManager.subscribe,
    sessionManager.getSnapshot,
    sessionManager.getSnapshot,
  );
}
