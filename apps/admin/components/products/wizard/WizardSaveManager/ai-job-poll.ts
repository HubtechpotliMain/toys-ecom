'use client';

import { aiApi } from '@/lib/api';

export type AiJobRecord = {
  id: string;
  status: string;
  error?: string | null;
  result?: unknown;
  progress?: number | null;
  metadata?: Record<string, unknown> | null;
};

const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'dead_letter']);

function pollIntervalMs(elapsedMs: number): number {
  if (elapsedMs < 10_000) return 2_000;
  if (elapsedMs < 30_000) return 5_000;
  return 10_000;
}

function jobStorageKey(productId: string) {
  return `kj:wizard-ai-job:${productId}`;
}

export function rememberAiJob(productId: string, jobId: string) {
  try {
    localStorage.setItem(jobStorageKey(productId), jobId);
  } catch {
    /* ignore */
  }
}

export function forgetAiJob(productId: string) {
  try {
    localStorage.removeItem(jobStorageKey(productId));
  } catch {
    /* ignore */
  }
}

export function recallAiJob(productId: string): string | null {
  try {
    return localStorage.getItem(jobStorageKey(productId));
  } catch {
    return null;
  }
}

export async function pollAiJob(
  jobId: string,
  opts?: {
    signal?: AbortSignal;
    onTick?: (job: AiJobRecord) => void;
  },
): Promise<AiJobRecord> {
  const started = Date.now();
  for (;;) {
    if (opts?.signal?.aborted) {
      throw new DOMException('Polling aborted', 'AbortError');
    }
    const res = await aiApi.job(jobId);
    const job = res.data as AiJobRecord;
    opts?.onTick?.(job);
    if (TERMINAL.has(job.status)) {
      return job;
    }
    const wait = pollIntervalMs(Date.now() - started);
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, wait);
      opts?.signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          reject(new DOMException('Polling aborted', 'AbortError'));
        },
        { once: true },
      );
    });
  }
}

/** Enqueue product_complete job (async) and poll until terminal. */
export async function runProductCompleteJob(
  productId: string,
  opts?: { signal?: AbortSignal; onTick?: (job: AiJobRecord) => void },
): Promise<AiJobRecord> {
  const created = await aiApi.enqueueProductComplete({ productId });
  const jobId = (created.data as { id?: string; jobId?: string })?.id
    ?? (created.data as { id?: string; jobId?: string })?.jobId;
  if (!jobId) throw new Error('AI job did not return an id');
  rememberAiJob(productId, jobId);
  try {
    const job = await pollAiJob(jobId, opts);
    if (TERMINAL.has(job.status) && job.status !== 'cancelled') {
      forgetAiJob(productId);
    }
    return job;
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    forgetAiJob(productId);
    throw e;
  }
}
