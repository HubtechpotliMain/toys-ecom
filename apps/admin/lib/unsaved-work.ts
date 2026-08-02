'use client';

import { useEffect } from 'react';

const dirtyIds = new Set<string>();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

export const unsavedWorkRegistry = {
  setDirty(id: string, dirty: boolean): void {
    if (dirty) dirtyIds.add(id);
    else dirtyIds.delete(id);
    notify();
  },
  register(id: string): void {
    // no-op until setDirty(true); ensures id namespace reserved
    void id;
  },
  unregister(id: string): void {
    dirtyIds.delete(id);
    notify();
  },
  hasDirty(): boolean {
    return dirtyIds.size > 0;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Test helper */
  _reset(): void {
    dirtyIds.clear();
    notify();
  },
};

/** Opt-in: forms call this with their dirty flag so Stage 1 Sign Out can confirm. */
export function useRegisterUnsavedWork(id: string, isDirty: boolean): void {
  useEffect(() => {
    unsavedWorkRegistry.setDirty(id, isDirty);
    return () => unsavedWorkRegistry.unregister(id);
  }, [id, isDirty]);
}
