'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { getQueryErrorMessage } from '@/lib/api-client';

/**
 * One mutation lifecycle for every CMS entity.
 *
 * The three editors each grew their own save/publish handling and each broke
 * differently: policies never called a publish API at all, the page builder had
 * no error handling on any of its six mutations, and only blogs sequenced
 * save-then-publish correctly. This hook is the single implementation.
 *
 * Guarantees:
 *  - **Save-before-publish.** Publish always flushes pending edits first and
 *    awaits them, so the version that goes live is the one on screen.
 *  - **Single-flight.** A second click while a mutation is in flight is
 *    ignored; it cannot produce a duplicate write.
 *  - **No silent failure.** Every path ends in `saved`, `published` or `error`
 *    with a real message.
 *  - **Server-authoritative.** The canonical entity returned by the API is what
 *    the caller stores, not the optimistic local guess.
 */

export type SaveState =
  | { status: 'idle' }
  | { status: 'dirty' }
  | { status: 'saving' }
  | { status: 'saved'; at: number }
  | { status: 'publishing' }
  | { status: 'published'; at: number }
  | { status: 'error'; message: string; during: 'save' | 'publish' | 'unpublish' };

export interface ContentEditorOptions<T> {
  /** Persist the current draft. Must resolve with the canonical saved entity. */
  save: () => Promise<T>;
  /** Promote the saved draft. Omit for entities that cannot be published. */
  publish?: () => Promise<T>;
  unpublish?: () => Promise<T>;
  /** Applied after every successful mutation so local state matches the server. */
  onServerState?: (entity: T) => void;
  /** Query keys to invalidate after any successful mutation. */
  invalidateKeys?: QueryKey[];
  /** Autosave debounce. Set to 0 to disable autosave entirely. */
  autosaveMs?: number;
}

export interface ContentEditor {
  state: SaveState;
  isDirty: boolean;
  isBusy: boolean;
  /** Mark the draft as changed — drives autosave and the unsaved-changes guard. */
  markDirty: () => void;
  save: () => Promise<boolean>;
  publish: () => Promise<boolean>;
  unpublish: () => Promise<boolean>;
  /** Clear an error without retrying. */
  dismissError: () => void;
}

export function useContentEditor<T>(options: ContentEditorOptions<T>): ContentEditor {
  const { autosaveMs = 2000 } = options;

  const [state, setState] = useState<SaveState>({ status: 'idle' });
  const [isDirty, setIsDirty] = useState(false);

  // Everything the async paths read goes through refs. Reading `isDirty` or the
  // callbacks from a render closure is exactly how the old code published a
  // stale draft: the click handler saw the value from before the last keystroke.
  const dirtyRef = useRef(false);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const qc = useQueryClient();

  const invalidate = useCallback(() => {
    for (const key of optionsRef.current.invalidateKeys ?? []) {
      void qc.invalidateQueries({ queryKey: key });
    }
  }, [qc]);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setIsDirty(true);
    setState((s) => (s.status === 'saving' || s.status === 'publishing' ? s : { status: 'dirty' }));
  }, []);

  /** Persist the draft. Returns false on failure; never throws. */
  const runSave = useCallback(async (): Promise<boolean> => {
    setState({ status: 'saving' });
    try {
      const entity = await optionsRef.current.save();
      dirtyRef.current = false;
      setIsDirty(false);
      optionsRef.current.onServerState?.(entity);
      invalidate();
      setState({ status: 'saved', at: Date.now() });
      return true;
    } catch (err) {
      setState({ status: 'error', message: getQueryErrorMessage(err), during: 'save' });
      return false;
    }
  }, [invalidate]);

  /** Serialise every mutation through one slot so double-clicks cannot stack. */
  const single = useCallback((run: () => Promise<boolean>): Promise<boolean> => {
    if (inFlight.current) return inFlight.current;
    const p = run().finally(() => {
      inFlight.current = null;
    });
    inFlight.current = p;
    return p;
  }, []);

  const save = useCallback(() => single(runSave), [single, runSave]);

  const publish = useCallback(
    () =>
      single(async () => {
        const doPublish = optionsRef.current.publish;
        if (!doPublish) return false;

        // Flush first — and bail out if that fails, so we never publish a
        // version the operator cannot see.
        if (dirtyRef.current) {
          setState({ status: 'saving' });
          try {
            const saved = await optionsRef.current.save();
            dirtyRef.current = false;
            setIsDirty(false);
            optionsRef.current.onServerState?.(saved);
          } catch (err) {
            setState({ status: 'error', message: getQueryErrorMessage(err), during: 'save' });
            return false;
          }
        }

        setState({ status: 'publishing' });
        try {
          const entity = await doPublish();
          optionsRef.current.onServerState?.(entity);
          invalidate();
          setState({ status: 'published', at: Date.now() });
          return true;
        } catch (err) {
          setState({ status: 'error', message: getQueryErrorMessage(err), during: 'publish' });
          return false;
        }
      }),
    [single, invalidate],
  );

  const unpublish = useCallback(
    () =>
      single(async () => {
        const doUnpublish = optionsRef.current.unpublish;
        if (!doUnpublish) return false;
        setState({ status: 'publishing' });
        try {
          const entity = await doUnpublish();
          optionsRef.current.onServerState?.(entity);
          invalidate();
          setState({ status: 'saved', at: Date.now() });
          return true;
        } catch (err) {
          setState({ status: 'error', message: getQueryErrorMessage(err), during: 'unpublish' });
          return false;
        }
      }),
    [single, invalidate],
  );

  // Autosave: fires after a pause in typing, never mid-mutation.
  useEffect(() => {
    if (!autosaveMs || !isDirty) return;
    const t = setTimeout(() => {
      if (!dirtyRef.current || inFlight.current) return;
      void save();
    }, autosaveMs);
    return () => clearTimeout(t);
  }, [isDirty, autosaveMs, save, state.status]);

  // Warn before losing unsaved work on reload/close.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const isBusy = state.status === 'saving' || state.status === 'publishing';

  const dismissError = useCallback(() => {
    setState((s) => (s.status === 'error' ? { status: dirtyRef.current ? 'dirty' : 'idle' } : s));
  }, []);

  return useMemo(
    () => ({ state, isDirty, isBusy, markDirty, save, publish, unpublish, dismissError }),
    [state, isDirty, isBusy, markDirty, save, publish, unpublish, dismissError],
  );
}
