import { Injectable } from '@nestjs/common';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import type { QueueName } from '../../../queue/queue.module';

export interface QueueStats {
  name: QueueName;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: boolean;
  enabled: boolean;
}

export interface FailedJobSummary {
  id: string;
  name: string;
  failedReason: string | null;
  timestamp: number | null;
  processedOn: number | null;
  finishedOn: number | null;
  attemptsMade: number;
  dataPreview: Record<string, unknown>;
}

@Injectable()
export class QueueEngineService {
  constructor(private readonly queue: QueueService) {}

  async getQueueStats(name: QueueName): Promise<QueueStats> {
    if (!this.queue.enabled) {
      return {
        name,
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
        delayed: 0,
        paused: false,
        enabled: false,
      };
    }
    const q = this.queue.getQueue(name);
    const [waiting, active, completed, failed, delayed, paused] = await Promise.all([
      q.getWaitingCount(),
      q.getActiveCount(),
      q.getCompletedCount(),
      q.getFailedCount(),
      q.getDelayedCount(),
      q.isPaused(),
    ]);
    return {
      name,
      waiting,
      active,
      completed,
      failed,
      delayed,
      paused,
      enabled: true,
    };
  }

  async getAllQueueStats(): Promise<QueueStats[]> {
    return Promise.all(Object.values(QUEUE_NAMES).map((name) => this.getQueueStats(name)));
  }

  async getOverview() {
    const stats = await this.getAllQueueStats();
    const totals = stats.reduce(
      (acc, q) => ({
        waiting: acc.waiting + q.waiting,
        active: acc.active + q.active,
        failed: acc.failed + q.failed,
        completed: acc.completed + q.completed,
        paused: acc.paused + (q.paused ? 1 : 0),
      }),
      { waiting: 0, active: 0, failed: 0, completed: 0, paused: 0 },
    );
    return {
      enabled: this.queue.enabled,
      queueCount: stats.length,
      totals,
      queues: stats,
    };
  }

  private serializeFailedJob(job: {
    id?: string;
    name: string;
    failedReason?: string;
    timestamp?: number;
    processedOn?: number;
    finishedOn?: number;
    attemptsMade?: number;
    data: unknown;
  }): FailedJobSummary {
    const data = job.data && typeof job.data === 'object' ? (job.data as Record<string, unknown>) : {};
    const preview: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data).slice(0, 8)) {
      preview[key] =
        typeof value === 'string' && value.length > 120 ? `${value.slice(0, 120)}…` : value;
    }
    return {
      id: String(job.id),
      name: job.name,
      failedReason: job.failedReason ?? null,
      timestamp: job.timestamp ?? null,
      processedOn: job.processedOn ?? null,
      finishedOn: job.finishedOn ?? null,
      attemptsMade: job.attemptsMade ?? 0,
      dataPreview: preview,
    };
  }

  async getFailedJobs(queueName: QueueName, limit = 20): Promise<FailedJobSummary[]> {
    if (!this.queue.enabled) return [];
    const q = this.queue.getQueue(queueName);
    const jobs = await q.getFailed(0, limit - 1);
    return jobs.map((job) =>
      this.serializeFailedJob({
        id: job.id,
        name: job.name,
        failedReason: job.failedReason,
        timestamp: job.timestamp,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
        attemptsMade: job.attemptsMade,
        data: job.data,
      }),
    );
  }

  async getDlqOverview(limitPerQueue = 10) {
    const queues = await this.getAllQueueStats();
    const dlq = await Promise.all(
      queues
        .filter((q) => q.failed > 0 || q.enabled)
        .map(async (q) => ({
          queue: q.name,
          failedCount: q.failed,
          paused: q.paused,
          jobs: q.failed > 0 ? await this.getFailedJobs(q.name, limitPerQueue) : [],
        })),
    );
    const totalFailed = dlq.reduce((n, q) => n + q.failedCount, 0);
    return { totalFailed, queues: dlq.filter((q) => q.failedCount > 0 || q.jobs.length > 0) };
  }

  async retryFailed(queueName: QueueName, jobId: string) {
    if (!this.queue.enabled) return { ok: false, reason: 'queues_disabled' };
    const q = this.queue.getQueue(queueName);
    const job = await q.getJob(jobId);
    if (!job) return { ok: false, reason: 'job_not_found' };
    await job.retry();
    return { ok: true, jobId };
  }

  async retryAllFailed(queueName: QueueName, limit = 50) {
    if (!this.queue.enabled) return { ok: false, reason: 'queues_disabled', retried: 0 };
    const q = this.queue.getQueue(queueName);
    const jobs = await q.getFailed(0, limit - 1);
    let retried = 0;
    for (const job of jobs) {
      await job.retry();
      retried++;
    }
    return { ok: true, queue: queueName, retried };
  }

  async removeFailedJob(queueName: QueueName, jobId: string) {
    if (!this.queue.enabled) return { ok: false, reason: 'queues_disabled' };
    const q = this.queue.getQueue(queueName);
    const job = await q.getJob(jobId);
    if (!job) return { ok: false, reason: 'job_not_found' };
    await job.remove();
    return { ok: true, jobId };
  }

  async pauseQueue(queueName: QueueName) {
    if (!this.queue.enabled) return { ok: false, reason: 'queues_disabled' };
    const q = this.queue.getQueue(queueName);
    await q.pause();
    return { ok: true, queue: queueName, paused: true };
  }

  async resumeQueue(queueName: QueueName) {
    if (!this.queue.enabled) return { ok: false, reason: 'queues_disabled' };
    const q = this.queue.getQueue(queueName);
    await q.resume();
    return { ok: true, queue: queueName, paused: false };
  }

  async drainQueue(queueName: QueueName) {
    if (!this.queue.enabled) return { ok: false, reason: 'queues_disabled' };
    const q = this.queue.getQueue(queueName);
    await q.drain();
    return { ok: true, queue: queueName };
  }
}
