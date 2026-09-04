'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import type { SaveIndicator } from '../StickyActionBar';

export type WizardSavePhase = SaveIndicator | 'error';

export type WizardSaveSource = 'manual' | 'autosave' | 'continue';

type RunOptions = {
  source?: WizardSaveSource;
  /** Soft success: persist ok but preview refresh failed */
  softErrorMessage?: string;
};

const AUTOSAVE_IDLE_MS = 25_000;

function newRequestId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `save-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Central save orchestration for the enterprise product wizard.
 * Only the latest successful requestId may transition UI to Saved.
 */
export function useWizardSaveManager(opts: {
  productId: string | undefined;
  queryClient: QueryClient;
  onAutosave: () => Promise<void>;
}) {
  const { productId, queryClient, onAutosave } = opts;
  const [phase, setPhase] = useState<WizardSavePhase>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const latestRequestId = useRef<string | null>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onAutosaveRef = useRef(onAutosave);
  onAutosaveRef.current = onAutosave;

  const dirty = phase === 'unsaved' || phase === 'error';
  const saving = phase === 'saving';

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    }
  }, []);

  const scheduleAutosave = useCallback(() => {
    if (!productId) return;
    clearAutosaveTimer();
    autosaveTimer.current = setTimeout(() => {
      autosaveTimer.current = null;
      void onAutosaveRef.current().catch(() => {
        /* errors handled inside run() */
      });
    }, AUTOSAVE_IDLE_MS);
  }, [productId, clearAutosaveTimer]);

  useEffect(() => () => clearAutosaveTimer(), [clearAutosaveTimer]);

  const markDirty = useCallback(() => {
    setPhase((prev) => (prev === 'saving' ? prev : 'unsaved'));
    setLastError(null);
    scheduleAutosave();
  }, [scheduleAutosave]);

  const markFieldDirty = useCallback(
    (changed: boolean) => {
      if (changed) markDirty();
    },
    [markDirty],
  );

  const invalidateProductTargets = useCallback(
    async (id: string) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(id) }),
        queryClient.invalidateQueries({ queryKey: ['pim', 'intelligence', id] }),
        queryClient.invalidateQueries({ queryKey: ['pim', 'form', id] }),
        queryClient.invalidateQueries({ queryKey: ['product-preview', id] }),
        queryClient.invalidateQueries({ queryKey: ['pim', 'content', id] }),
        queryClient.invalidateQueries({ queryKey: ['plm', 'lifecycle', id] }),
      ]);
    },
    [queryClient],
  );

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, options?: RunOptions): Promise<T | undefined> => {
      const requestId = newRequestId();
      latestRequestId.current = requestId;
      const started = Date.now();
      const source = options?.source ?? 'manual';
      setPhase('saving');
      setLastError(null);
      clearAutosaveTimer();

      try {
        const result = await fn();

        // Only latest request may finish as Saved
        if (latestRequestId.current !== requestId) {
          return result;
        }

        setPhase('saved');
        setLastSavedAt(Date.now());
        setLastError(options?.softErrorMessage ?? null);

        if (productId) {
          try {
            await invalidateProductTargets(productId);
          } catch {
            if (latestRequestId.current === requestId) {
              setLastError('Saved successfully. Couldn\'t refresh preview. Retry');
            }
          }
        }

        if (typeof window !== 'undefined') {
          // Structured observability for catalog ops
          // eslint-disable-next-line no-console
          console.info(
            JSON.stringify({
              msg: 'wizard_save',
              productId: productId ?? null,
              source,
              ok: true,
              durationMs: Date.now() - started,
              softError: Boolean(options?.softErrorMessage),
            }),
          );
        }

        return result;
      } catch (e) {
        if (latestRequestId.current !== requestId) {
          throw e;
        }
        setPhase('error');
        const message =
          e instanceof Error && e.message
            ? e.message
            : 'Could not save. Retry';
        setLastError(message);

        if (typeof window !== 'undefined') {
          // eslint-disable-next-line no-console
          console.info(
            JSON.stringify({
              msg: 'wizard_save',
              productId: productId ?? null,
              source,
              ok: false,
              durationMs: Date.now() - started,
              error: message.slice(0, 200),
            }),
          );
        }
        throw e;
      }
    },
    [clearAutosaveTimer, invalidateProductTargets, productId],
  );

  /** Force Saved without network (e.g. no-op step). Still respects requestId if mid-save. */
  const markSavedLocal = useCallback(() => {
    const requestId = newRequestId();
    latestRequestId.current = requestId;
    clearAutosaveTimer();
    setPhase('saved');
    setLastSavedAt(Date.now());
    setLastError(null);
  }, [clearAutosaveTimer]);

  const indicator: SaveIndicator =
    phase === 'error' ? 'failed' : phase === 'saving' ? 'saving' : phase === 'unsaved' ? 'unsaved' : 'saved';

  return {
    phase,
    indicator,
    dirty,
    saving,
    lastSavedAt,
    lastError,
    markDirty,
    markFieldDirty,
    markSavedLocal,
    run,
    invalidateProductTargets,
    clearAutosaveTimer,
  };
}
