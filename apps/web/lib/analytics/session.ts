/**
 * A visit, as one browser tab sees it.
 *
 * Until now nothing on the storefront could say "these events were one
 * visit", so orders per 100 sessions, reformulation and scroll depth could
 * not be computed. This is a random id kept in sessionStorage (one per tab),
 * renewed after 30 idle minutes. It identifies a visit, not a person: it is
 * not a cookie, it never leaves this origin except inside our own first-party
 * events, and it is gone when the tab closes.
 */
const KEY = 'kj_session_v1';
export const SESSION_IDLE_MS = 30 * 60_000;

export interface SessionState {
  id: string;
  /** True on the call that created (or renewed) the session. */
  isNew: boolean;
}

interface Stored {
  id: string;
  last: number;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** Private windows and blocked storage: keep one id for the life of the page instead. */
let memory: Stored | null = null;

function newId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  // Very old browsers: random enough to tell visits apart; never used for security.
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function read(storage: StorageLike | null): Stored | null {
  if (!storage) return memory;
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return memory;
    const v = JSON.parse(raw) as Partial<Stored>;
    return typeof v.id === 'string' && typeof v.last === 'number' ? { id: v.id, last: v.last } : null;
  } catch {
    return memory;
  }
}

function write(storage: StorageLike | null, value: Stored): void {
  memory = value;
  if (!storage) return;
  try {
    storage.setItem(KEY, JSON.stringify(value));
  } catch {
    /* quota or private mode: the in-memory copy carries the page */
  }
}

/** The current visit, renewed when the last activity is older than the idle limit. */
export function touchSession(now: number = Date.now(), storage: StorageLike | null = defaultStorage()): SessionState {
  const current = read(storage);
  if (current && now - current.last <= SESSION_IDLE_MS && now >= current.last - 60_000) {
    write(storage, { id: current.id, last: now });
    return { id: current.id, isNew: false };
  }
  const id = newId();
  write(storage, { id, last: now });
  return { id, isNew: true };
}

/** For tests. */
export function resetSessionMemory(): void {
  memory = null;
}
