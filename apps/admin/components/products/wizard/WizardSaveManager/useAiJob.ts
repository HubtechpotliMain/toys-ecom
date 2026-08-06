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
  startedAt?: string | null;
  updatedAt?: string;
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
const ORPHAN_PENDING_MS = 90_000;
const UX_STUCK_MS = 3 * 60 * 1000;
const MAX_JOB_MS = 10 * 60 * 1000;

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

function isClientOrphaned(job: AiJobRecord): boolean {
  if (job.status !== 'pending') return false;
  if (job.startedAt) return false;
  const created = job.createdAt ? Date.parse(job.createdAt) : NaN;
  if (!Number.isFinite(created)) return false;
  return Date.now() - created > ORPHAN_PENDING_MS;
}

function isUxStuck(job: AiJobRecord, createdAt?: string | null): boolean {
  if (job.status !== 'pending' || job.startedAt) return false;
  const created = createdAt ? Date.parse(createdAt) : job.createdAt ? Date.parse(job.createdAt) : NaN;
  if (!Number.isFinite(created)) return false;
  return Date.now() - created > UX_STUCK_MS;
}

async function fetchJob(jobId: string): Promise<AiJobRecord> {
  const res = await aiApi.job(jobId);
  return res.data as AiJobRecord;
}

async function forceFailJobQuiet(jobId: string): Promise<void> {
  try {
    await aiApi.forceFailJob(jobId);
  } catch {
    /* ignore 404 / already terminal */
  }
}

async function pollUntilTerminal(
  jobId: string,
  opts: {
    signal?: AbortSignal;
    onTick?: (job: AiJobRecord) => void;
    createdAt?: string | null;
    onOrphan?: (job: AiJobRecord) => Promise<void>;
  },
): Promise<AiJobRecord> {
  const started = Date.now();
  let lastRedispatchAt = 0;

  for (;;) {
    if (opts.signal?.aborted) {
      throw new DOMException('Polling aborted', 'AbortError');
    }

    const job = await fetchJob(jobId);
    opts.onTick?.(job);

    if (TERMINAL.has(job.status)) return job;

    if (isClientOrphaned(job) && opts.onOrphan) {
      const now = Date.now();
      if (now - lastRedispatchAt >= ORPHAN_PENDING_MS) {
        lastRedispatchAt = now;
        await opts.onOrphan(job);
      }
      continue;
    }

    const createdMs = opts.createdAt ? Date.parse(opts.createdAt) : job.createdAt ? Date.parse(job.createdAt) : started;

    if (isUxStuck(job, opts.createdAt ?? job.createdAt)) {
      await forceFailJobQuiet(jobId);
      return {
        ...job,
        status: 'failed',
        error: job.error ?? 'Job stuck — took too long. Retry',
        metadata: { ...job.metadata, stage: 'stuck' },
      };
    }

    if (Date.now() - (Number.isFinite(createdMs) ? createdMs : started) > MAX_JOB_MS) {
      await forceFailJobQuiet(jobId);
      return {
        ...job,
        status: 'failed',
        error: job.error ?? 'Job stuck — took too long. Retry',
        metadata: { ...job.metadata, stage: 'stuck' },
      };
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

async function resolveJobId(productId: string): Promise<{ jobId: string; createdAt?: string } | null> {
  const stored = recallStoredJob(productId);
  if (stored) {
    try {
      const job = await fetchJob(stored.jobId);
      return { jobId: job.id, createdAt: job.createdAt };
    } catch {
      forgetStoredJob(productId);
    }
  }

  try {
    const res = await aiApi.activeProductCompleteJob(productId);
    const data = res.data as { job?: { id: string; createdAt?: string } | null };
    if (data?.job?.id) {
      rememberStoredJob({ productId, jobId: data.job.id, jobType: 'product_complete' });
      return { jobId: data.job.id, createdAt: data.job.createdAt };
    }
  } catch {
    /* ignore */
  }

  return null;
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
  const [resumedFromMount, setResumedFromMount] = useState(false);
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

  const handleTerminal = useCallback(
    async (job: AiJobRecord) => {
      applyTick(job);
      setLastResult(job.result ?? null);
      if (productId && TERMINAL.has(job.status) && job.status !== 'cancelled') {
        forgetStoredJob(productId);
      }
      if (onCompleteRef.current) {
        await onCompleteRef.current(job);
      }
    },
    [applyTick, productId],
  );

  const redispatchJob = useCallback(async (id: string) => {
    await aiApi.redispatchJob(id);
    // eslint-disable-next-line no-console
    console.info(JSON.stringify({ msg: 'ai_job.client_redispatch', jobId: id, productId }));
  }, [productId]);

  const watchJob = useCallback(
    async (id: string, createdAt?: string | null, fromResume = false) => {
      stopPolling();
      const ac = new AbortController();
      abortRef.current = ac;
      setBusy(true);
      setError(null);
      setJobId(id);
      if (fromResume) setResumedFromMount(true);

      try {
        const job = await pollUntilTerminal(id, {
          signal: ac.signal,
          createdAt,
          onTick: applyTick,
          onOrphan: async () => {
            await redispatchJob(id);
          },
        });
        await handleTerminal(job);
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
    [applyTick, handleTerminal, redispatchJob, stopPolling],
  );

  const startProductComplete = useCallback(async () => {
    if (!productId) throw new Error('Create the product draft first');
    stopPolling();
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy(true);
    setError(null);
    setStage('generating_content');
    setResumedFromMount(false);
    setJobId('sync');
    setStatus('processing');
    forgetStoredJob(productId);

    try {
      const res = await aiApi.generateCompleteProductSync(
        { productId },
        { signal: ac.signal, timeoutMs: 90_000 },
      );
      const data = res.data as {
        async?: boolean;
        id?: string;
        jobId?: string;
        createdAt?: string;
        result?: { written?: string[] };
        written?: string[];
        status?: string;
      };

      // Backward compat: older API always enqueues async even with ?mode=sync
      if (data.async) {
        const id = data.id ?? data.jobId;
        if (!id) throw new Error('AI job did not return an id');
        rememberStoredJob({ productId, jobId: id, jobType: 'product_complete' });
        setJobId(id);
        setStatus(data.status ?? 'pending');
        setStage('queued');
        return await watchJob(id, data.createdAt ?? null);
      }

      const written = data.written ?? data.result?.written ?? [];
      const job: AiJobRecord = {
        id: 'sync',
        status: 'completed',
        result: { written, ...(data.result ?? {}) },
        metadata: { stage: 'completed' },
      };
      setStage('completed');
      setStatus('completed');
      await handleTerminal(job);
      return job;
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e;
      const message = e instanceof Error ? e.message : 'Could not generate AI content';
      setError(message);
      setStage('failed');
      throw e;
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }, [handleTerminal, productId, stopPolling, watchJob]);

  const resume = useCallback(async () => {
    if (!productId) return null;

    const resolved = await resolveJobId(productId);
    if (!resolved) return null;

    const { jobId: id, createdAt } = resolved;

    // eslint-disable-next-line no-console
    console.info(JSON.stringify({ msg: 'ai_job.ui_resumed', productId, jobId: id, jobType: 'product_complete' }));

    const current = await fetchJob(id);

    if (current.status === 'completed') {
      setResumedFromMount(true);
      await handleTerminal(current);
      return current;
    }

    if (TERMINAL.has(current.status)) {
      forgetStoredJob(productId);
      applyTick(current);
      setStage(readStage(current));
      setError(current.error ?? 'AI generation failed. Retry');
      return current;
    }

    if (isClientOrphaned(current)) {
      await forceFailJobQuiet(id);
      forgetStoredJob(productId);
      return null;
    }

    return watchJob(id, createdAt ?? current.createdAt ?? null, true);
  }, [applyTick, handleTerminal, productId, watchJob]);

  const cancel = useCallback(async () => {
    const id = jobId;
    stopPolling();
    if (id && id !== 'sync') {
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
    setResumedFromMount(false);
  }, [jobId, productId, stopPolling]);

  const retry = useCallback(async () => {
    if (!productId) throw new Error('Create the product draft first');
    setResumedFromMount(false);
    setError(null);

    const resolved = await resolveJobId(productId);
    if (resolved?.jobId) {
      await forceFailJobQuiet(resolved.jobId);
    }
    if (jobId && jobId !== 'sync') {
      await forceFailJobQuiet(jobId);
    }

    forgetStoredJob(productId);
    return startProductComplete();
  }, [jobId, productId, startProductComplete]);

  const setOnComplete = useCallback((fn: ((job: AiJobRecord) => void | Promise<void>) | null) => {
    onCompleteRef.current = fn;
  }, []);

  const clearResumedFromMount = useCallback(() => setResumedFromMount(false), []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  return {
    busy,
    jobId,
    status,
    stage,
    stageLabel: stageLabel(stage),
    error,
    lastResult,
    resumedFromMount,
    clearResumedFromMount,
    startProductComplete,
    resume,
    cancel,
    retry,
    setOnComplete,
  };
}

/** @deprecated use useAiJob */
export async function runProductCompleteJob(
  productId: string,
  opts?: { signal?: AbortSignal; onTick?: (job: AiJobRecord) => void },
): Promise<AiJobRecord> {
  opts?.onTick?.({
    id: 'sync',
    status: 'processing',
    metadata: { stage: 'generating_content' },
  });
  const res = await aiApi.generateCompleteProductSync(
    { productId },
    { signal: opts?.signal, timeoutMs: 90_000 },
  );
  const data = res.data as {
    result?: { written?: string[] };
    written?: string[];
  };
  const written = data.written ?? data.result?.written ?? [];
  const job: AiJobRecord = {
    id: 'sync',
    status: 'completed',
    result: { written, ...(data.result ?? {}) },
    metadata: { stage: 'completed' },
  };
  opts?.onTick?.(job);
  return job;
}

export const pollAiJob = (jobId: string, opts?: { signal?: AbortSignal; onTick?: (job: AiJobRecord) => void; createdAt?: string | null }) =>
  pollUntilTerminal(jobId, opts ?? {});

export const rememberAiJob = (productId: string, jobId: string) =>
  rememberStoredJob({ productId, jobId, jobType: 'product_complete' });
export const forgetAiJob = forgetStoredJob;
export const recallAiJob = (productId: string) => recallStoredJob(productId)?.jobId ?? null;
