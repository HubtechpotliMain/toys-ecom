'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { aiApi } from '@/lib/api';

export type AiJobRecord = {
  id: string;
  status: string;
  error?: string | null;
  result?: unknown;
  progress?: number | null;
  metadata?: Record<string, unknown> | null;
  createdAt?: string;
};

export type AiJobStage =
  | 'queued'
  | 'generating_content'
  | 'generating_seo'
  | 'generating_faqs'
  | 'saving'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'stuck'
  | null;

export type StoredAiJob = {
  productId: string;
  jobId: string;
  jobType: string;
};

const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'dead_letter']);
const STUCK_MS = 10 * 60 * 1000;

function pollIntervalMs(elapsedMs: number): number {
  if (elapsedMs < 10_000) return 2_000;
  if (elapsedMs < 30_000) return 5_000;
  return 10_000;
}

function storageKey(productId: string) {
  return `kj:wizard-ai-job-v2:${productId}`;
}

export function rememberStoredJob(job: StoredAiJob) {
  try {
    localStorage.setItem(storageKey(job.productId), JSON.stringify(job));
  } catch {
    /* ignore */
  }
}

export function forgetStoredJob(productId: string) {
  try {
    localStorage.removeItem(storageKey(productId));
    // migrate away from v1 jobId-only key
    localStorage.removeItem(`kj:wizard-ai-job:${productId}`);
  } catch {
    /* ignore */
  }
}

export function recallStoredJob(productId: string): StoredAiJob | null {
  try {
    const raw = localStorage.getItem(storageKey(productId));
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAiJob;
      if (parsed?.jobId && parsed.productId === productId) return parsed;
    }
    // migrate v1
    const legacy = localStorage.getItem(`kj:wizard-ai-job:${productId}`);
    if (legacy) {
      return { productId, jobId: legacy, jobType: 'product_complete' };
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function stageLabel(stage: AiJobStage): string {
  switch (stage) {
    case 'queued':
      return 'Queued';
    case 'generating_content':
      return 'Generating description';
    case 'generating_seo':
      return 'Generating SEO';
    case 'generating_faqs':
      return 'Generating FAQs';
    case 'saving':
      return 'Saving';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    case 'stuck':
      return 'Job stuck — Retry';
    default:
      return 'Generating…';
  }
}

function readStage(job: AiJobRecord): AiJobStage {
  const s = job.metadata?.stage;
  if (typeof s === 'string') return s as AiJobStage;
  if (job.status === 'pending') return 'queued';
  if (job.status === 'processing') return 'generating_content';
  if (job.status === 'completed') return 'completed';
  if (job.status === 'cancelled') return 'cancelled';
  if (job.status === 'failed' || job.status === 'dead_letter') return 'failed';
  return null;
}

async function pollUntilTerminal(
  jobId: string,
  opts: {
    signal?: AbortSignal;
    onTick?: (job: AiJobRecord) => void;
    createdAt?: string | null;
  },
): Promise<AiJobRecord> {
  const started = Date.now();
  for (;;) {
    if (opts.signal?.aborted) {
      throw new DOMException('Polling aborted', 'AbortError');
    }
    const res = await aiApi.job(jobId);
    const job = res.data as AiJobRecord;
    opts.onTick?.(job);

    if (TERMINAL.has(job.status)) return job;

    const createdMs = opts.createdAt ? Date.parse(opts.createdAt) : started;
    if (Date.now() - (Number.isFinite(createdMs) ? createdMs : started) > STUCK_MS) {
      return { ...job, status: 'failed', error: 'Job stuck — took too long. Retry', metadata: { ...job.metadata, stage: 'stuck' } };
    }

    const wait = pollIntervalMs(Date.now() - started);
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, wait);
      opts.signal?.addEventListener(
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

/**
 * Reusable AI job lifecycle: start / resume / cancel / retry with backoff poll.
 */
export function useAiJob(productId: string | undefined) {
  const [busy, setBusy] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [stage, setStage] = useState<AiJobStage>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<unknown>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onCompleteRef = useRef<((job: AiJobRecord) => void | Promise<void>) | null>(null);

  const stopPolling = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const applyTick = useCallback((job: AiJobRecord) => {
    setJobId(job.id);
    setStatus(job.status);
    setStage(readStage(job));
    setError(job.error ?? null);
  }, []);

  const watchJob = useCallback(
    async (id: string, createdAt?: string | null) => {
      stopPolling();
      const ac = new AbortController();
      abortRef.current = ac;
      setBusy(true);
      setError(null);
      setJobId(id);
      try {
        const job = await pollUntilTerminal(id, {
          signal: ac.signal,
          createdAt,
          onTick: applyTick,
        });
        applyTick(job);
        setLastResult(job.result ?? null);
        if (productId && TERMINAL.has(job.status) && job.status !== 'cancelled') {
          forgetStoredJob(productId);
        }
        if (onCompleteRef.current) {
          await onCompleteRef.current(job);
        }
        return job;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw e;
        const message = e instanceof Error ? e.message : 'AI job failed';
        setError(message);
        setStage('failed');
        throw e;
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [applyTick, productId, stopPolling],
  );

  const startProductComplete = useCallback(async () => {
    if (!productId) throw new Error('Create the product draft first');
    setBusy(true);
    setError(null);
    setStage('queued');
    try {
      const created = await aiApi.enqueueProductComplete({ productId });
      const data = created.data as { id?: string; jobId?: string; status?: string; createdAt?: string };
      const id = data.id ?? data.jobId;
      if (!id) throw new Error('AI job did not return an id');
      rememberStoredJob({ productId, jobId: id, jobType: 'product_complete' });
      setJobId(id);
      setStatus(data.status ?? 'pending');
      return await watchJob(id, data.createdAt ?? null);
    } catch (e) {
      setBusy(false);
      if ((e as Error)?.name === 'AbortError') throw e;
      const message = e instanceof Error ? e.message : 'Could not start AI job';
      setError(message);
      setStage('failed');
      throw e;
    }
  }, [productId, watchJob]);

  const resume = useCallback(async () => {
    if (!productId) return null;
    const stored = recallStoredJob(productId);
    if (!stored) return null;
    // eslint-disable-next-line no-console
    console.info(JSON.stringify({ msg: 'ai_job.ui_resumed', productId, jobId: stored.jobId, jobType: stored.jobType }));
    return watchJob(stored.jobId);
  }, [productId, watchJob]);

  const cancel = useCallback(async () => {
    const id = jobId;
    stopPolling();
    if (id) {
      try {
        await aiApi.cancelJob(id);
      } catch {
        /* ignore */
      }
    }
    if (productId) forgetStoredJob(productId);
    setBusy(false);
    setStage('cancelled');
    setStatus('cancelled');
    setJobId(null);
  }, [jobId, productId, stopPolling]);

  const retry = useCallback(async () => {
    if (productId) forgetStoredJob(productId);
    return startProductComplete();
  }, [productId, startProductComplete]);

  const setOnComplete = useCallback((fn: ((job: AiJobRecord) => void | Promise<void>) | null) => {
    onCompleteRef.current = fn;
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  return {
    busy,
    jobId,
    status,
    stage,
    stageLabel: stageLabel(stage),
    error,
    lastResult,
    startProductComplete,
    resume,
    cancel,
    retry,
    setOnComplete,
  };
}

/** @deprecated use useAiJob — kept for any residual imports */
export async function runProductCompleteJob(
  productId: string,
  opts?: { signal?: AbortSignal; onTick?: (job: AiJobRecord) => void },
): Promise<AiJobRecord> {
  const created = await aiApi.enqueueProductComplete({ productId });
  const jobId = (created.data as { id?: string; jobId?: string })?.id
    ?? (created.data as { id?: string; jobId?: string })?.jobId;
  if (!jobId) throw new Error('AI job did not return an id');
  rememberStoredJob({ productId, jobId, jobType: 'product_complete' });
  try {
    const job = await pollUntilTerminal(jobId, opts ?? {});
    if (TERMINAL.has(job.status) && job.status !== 'cancelled') {
      forgetStoredJob(productId);
    }
    return job;
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    forgetStoredJob(productId);
    throw e;
  }
}

export const pollAiJob = (jobId: string, opts?: { signal?: AbortSignal; onTick?: (job: AiJobRecord) => void }) =>
  pollUntilTerminal(jobId, opts ?? {});

export const rememberAiJob = (productId: string, jobId: string) =>
  rememberStoredJob({ productId, jobId, jobType: 'product_complete' });
export const forgetAiJob = forgetStoredJob;
export const recallAiJob = (productId: string) => recallStoredJob(productId)?.jobId ?? null;
