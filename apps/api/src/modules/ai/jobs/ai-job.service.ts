import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { AppConfigService } from '../../../config/config.service';
import { QueueService } from '../../../queue/queue.module';
import { AiPlatformRepository } from '../ai-platform.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import type { SeoMetaField } from '../services/seo-ai.service';
import { SeoAiService } from '../services/seo-ai.service';
import type { CreateAiJobInput, AiJobPayload, AiJobItem } from './ai-job.types';
import { ProductCompleteService } from '../services/product-complete.service';
import { ProviderManagerService } from '../providers/provider-manager.service';
import { classifyAiError } from '../providers/failover.utils';
import { AltBulkRunner } from '../claude/alt-gallery/alt-bulk.runner';
import { BULK_ALT_JOB_TYPE } from '../claude/alt-gallery/alt-gallery.repository';
import { AI_SYNC_BATCH_JOB_TYPE, AiSyncBatchRunner } from '../structured/ai-sync-batch.runner';

const ORPHAN_PENDING_MS = 90_000;
const STALE_PROCESSING_MS = 15 * 60 * 1000;
const ABANDONED_PENDING_MS = 24 * 60 * 60 * 1000;
const WATCHDOG_MS = 30_000;

type JobRow = Awaited<ReturnType<AiPlatformRepository['findJobById']>>[0];

export type AiJobStage =
  | 'queued'
  | 'generating_content'
  | 'generating_seo'
  | 'generating_faqs'
  | 'saving'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * Unified AI job dispatcher: BullMQ when Redis is healthy, otherwise LocalExecutor.
 * Never awaits processJob inside the HTTP request lifecycle.
 */
@Injectable()
export class AiJobService implements OnModuleInit {
  private readonly logger = new Logger(AiJobService.name);
  private readonly localQueue: AiJobPayload[] = [];
  private localRunning = false;
  private readonly watchdogScheduled = new Set<string>();

  constructor(
    private readonly repo: AiPlatformRepository,
    private readonly gateway: AiGatewayService,
    private readonly seoAi: SeoAiService,
    private readonly productComplete: ProductCompleteService,
    private readonly providers: ProviderManagerService,
    private readonly queue: QueueService,
    private readonly config: AppConfigService,
    @Optional() private readonly altRunner?: AltBulkRunner,
    @Optional() private readonly syncBatchRunner?: AiSyncBatchRunner,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'AiJobService', async () => {
      this.queue.registerWorker<AiJobPayload>(
        QUEUE_NAMES.AI,
        async (job) => this.processJob(job.data),
        this.config.ai.jobConcurrency,
      );
      await this.recoverOrphanedJobs();
    });
  }

  /** Server-side active job for product — used by admin resume without localStorage. */
  async getActiveProductCompleteJob(productId: string) {
    const [active] = await this.repo.findActiveProductCompleteJob(productId);
    return active ?? null;
  }

  private isOrphaned(job: Pick<JobRow, 'status' | 'startedAt' | 'createdAt' | 'metadata'>): boolean {
    if (job.status !== 'pending') return false;
    if (job.startedAt) return false;
    const meta = (job.metadata ?? {}) as Record<string, unknown>;
    const dispatchedAt = meta.dispatchedAt ? Date.parse(String(meta.dispatchedAt)) : NaN;
    const created = Number.isFinite(dispatchedAt)
      ? dispatchedAt
      : job.createdAt
        ? new Date(job.createdAt).getTime()
        : 0;
    return Date.now() - created > ORPHAN_PENDING_MS;
  }

  private isStaleProcessing(job: Pick<JobRow, 'status' | 'updatedAt'>): boolean {
    if (job.status !== 'processing') return false;
    const updated = job.updatedAt ? new Date(job.updatedAt).getTime() : 0;
    return Date.now() - updated > STALE_PROCESSING_MS;
  }

  private payloadFromJob(job: JobRow): AiJobPayload {
    const stored = (job.payload ?? {}) as Record<string, unknown>;
    const meta = (job.metadata ?? {}) as Record<string, unknown>;
    return {
      jobId: job.id,
      jobType: job.jobType as AiJobPayload['jobType'],
      module: job.module,
      feature: job.feature,
      promptSlug: job.promptSlug ?? undefined,
      promptVersionId: stored.promptVersionId as string | undefined,
      variables: stored.variables as Record<string, string> | undefined,
      items: stored.items as AiJobItem[] | undefined,
      userId: job.createdBy ?? undefined,
      metadata: { ...meta, ...((stored.metadata as Record<string, unknown>) ?? {}) },
    };
  }

  /** Cancel pending/processing product_complete jobs so sync generate can run cleanly. */
  async cancelActiveProductCompleteJobs(productId: string) {
    const [active] = await this.repo.findActiveProductCompleteJob(productId);
    if (!active) return;
    if (this.isStaleProcessing(active)) {
      await this.markStaleProcessingFailed(active.id);
      return;
    }
    await this.repo.updateJob(active.id, {
      status: 'cancelled',
      completedAt: new Date(),
      metadata: {
        ...((active.metadata as Record<string, unknown>) ?? {}),
        stage: 'cancelled' satisfies AiJobStage,
      },
    });
  }

  async forceFail(id: string) {
    const [job] = await this.repo.findJobById(id);
    if (!job) throw new NotFoundException('AI job not found');
    if (['completed', 'failed', 'cancelled', 'dead_letter'].includes(job.status)) {
      return job;
    }
    const [updated] = await this.repo.updateJob(id, {
      status: 'failed',
      error: 'Job cancelled by client — stuck or superseded',
      completedAt: new Date(),
      metadata: {
        ...((job.metadata as Record<string, unknown>) ?? {}),
        stage: 'failed' satisfies AiJobStage,
      },
    });
    return updated;
  }

  async forceRestartProductComplete(productId: string, userId: string) {
    await this.cancelActiveProductCompleteJobs(productId);
    return this.enqueue({
      jobType: 'product_complete',
      module: 'product',
      feature: 'complete_writer',
      userId,
      metadata: { productId },
      maxAttempts: 2,
    });
  }

  private scheduleExecutionWatchdog(payload: AiJobPayload) {
    if (this.watchdogScheduled.has(payload.jobId)) return;
    this.watchdogScheduled.add(payload.jobId);
    setTimeout(() => {
      this.watchdogScheduled.delete(payload.jobId);
      void this.runExecutionWatchdog(payload);
    }, WATCHDOG_MS);
  }

  private async runExecutionWatchdog(payload: AiJobPayload) {
    const [job] = await this.repo.findJobById(payload.jobId);
    if (!job || job.status !== 'pending' || job.startedAt) return;
    this.logger.log(
      JSON.stringify({
        msg: 'ai_job.watchdog_execute',
        jobId: payload.jobId,
        jobType: payload.jobType,
      }),
    );
    try {
      await this.processJob(payload);
    } catch (err) {
      this.logger.warn(
        JSON.stringify({
          msg: 'ai_job.watchdog_error',
          jobId: payload.jobId,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  private async markStaleProcessingFailed(jobId: string) {
    const [job] = await this.repo.findJobById(jobId);
    if (!job) return;
    await this.repo.updateJob(jobId, {
      status: 'failed',
      error: 'Job stuck in processing — marked failed. Retry to start again.',
      completedAt: new Date(),
      metadata: {
        ...((job.metadata as Record<string, unknown>) ?? {}),
        stage: 'failed' satisfies AiJobStage,
      },
    });
  }

  async redispatch(id: string) {
    const [job] = await this.repo.findJobById(id);
    if (!job) throw new NotFoundException('AI job not found');

    if (['completed', 'failed', 'cancelled', 'dead_letter'].includes(job.status)) {
      throw new BadRequestException(`Cannot redispatch job in status ${job.status}`);
    }

    if (this.isStaleProcessing(job)) {
      await this.markStaleProcessingFailed(id);
      throw new BadRequestException('Job was stuck in processing and marked failed. Retry to start a new job.');
    }

    if (job.status === 'processing' && !this.isStaleProcessing(job)) {
      throw new BadRequestException('Job is already processing');
    }

    const payload = this.payloadFromJob(job);
    const meta = (job.metadata ?? {}) as Record<string, unknown>;
    await this.repo.updateJob(id, {
      status: 'pending',
      metadata: {
        ...meta,
        stage: 'queued' satisfies AiJobStage,
        dispatchedAt: new Date().toISOString(),
        redispatchCount: (Number(meta.redispatchCount) || 0) + 1,
      },
    });

    await this.dispatch(payload);

    this.logger.log(
      JSON.stringify({
        msg: 'ai_job.redispatched',
        jobId: id,
        jobType: job.jobType,
      }),
    );

    const [canonical] = await this.repo.findJobById(id);
    return canonical ?? job;
  }

  private async recoverOrphanedJobs() {
    const cutoff = new Date(Date.now() - ORPHAN_PENDING_MS);
    // Bulk SEO jobs were never recovered, leaving them 'pending' forever after
    // a restart or a dropped queue message.
    const orphans = (
      await Promise.all(
        ['product_complete', 'bulk_seo_product_meta', BULK_ALT_JOB_TYPE, AI_SYNC_BATCH_JOB_TYPE].map((type) =>
          this.repo.findOrphanedPendingJobs(type, cutoff),
        ),
      )
    ).flat();
    for (const job of orphans) {
      try {
        // A job that never started within a day is stale intent (the 4 prod
        // jobs from Jul 31 all target one product). Re-running it would spend
        // quota on out-of-date, duplicated work, so close it visibly instead.
        const createdMs = job.createdAt ? new Date(job.createdAt).getTime() : Date.now();
        if (Date.now() - createdMs > ABANDONED_PENDING_MS) {
          await this.repo.updateJob(job.id, {
            status: 'cancelled',
            error: 'Abandoned: never started within 24h; not re-run automatically. Create a new job if still needed.',
            completedAt: new Date(),
            metadata: {
              ...((job.metadata as Record<string, unknown>) ?? {}),
              stage: 'cancelled' satisfies AiJobStage,
              abandonedBy: 'startup_recovery',
            },
          });
          this.logger.log(
            JSON.stringify({ msg: 'ai_job.abandoned', jobId: job.id, jobType: job.jobType }),
          );
          continue;
        }
        await this.redispatch(job.id);
        this.logger.log(
          JSON.stringify({
            msg: 'ai_job.startup_recovery',
            jobId: job.id,
            jobType: job.jobType,
          }),
        );
      } catch (err) {
        this.logger.warn(
          JSON.stringify({
            msg: 'ai_job.startup_recovery_failed',
            jobId: job.id,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      }
    }
  }

  async enqueue(input: CreateAiJobInput) {
    const totalItems =
      input.jobType === 'bulk_prompt' || input.jobType === 'bulk_seo_product_meta' || input.jobType === BULK_ALT_JOB_TYPE || input.jobType === AI_SYNC_BATCH_JOB_TYPE
        ? Math.max(input.items?.length ?? 0, 1)
        : 1;
    if (input.jobType === BULK_ALT_JOB_TYPE && !input.items?.length) {
      throw new BadRequestException('bulk_image_alt jobs require product items');
    }
    if (input.jobType === 'bulk_prompt' && !input.items?.length) {
      throw new BadRequestException('bulk_prompt jobs require items');
    }
    if (input.jobType === 'bulk_seo_product_meta' && !input.items?.length) {
      throw new BadRequestException('bulk_seo_product_meta jobs require product items');
    }
    if (input.jobType === 'gateway_complete' && !input.promptSlug && !input.promptVersionId) {
      throw new BadRequestException('gateway_complete jobs require a prompt');
    }
    if (input.jobType === 'product_complete' && !input.metadata?.productId) {
      throw new BadRequestException('product_complete jobs require metadata.productId');
    }

    if (input.jobType === 'product_complete' && !this.providers.hasLiveProvider()) {
      throw new ServiceUnavailableException(
        'No live AI provider configured. Set GEMINI_API_KEY or OPENAI_API_KEY on Railway.',
      );
    }

    // One active Product Complete job per product
    if (input.jobType === 'product_complete') {
      const productId = String(input.metadata!.productId);
      const [active] = await this.repo.findActiveProductCompleteJob(productId);
      if (active) {
        if (this.isStaleProcessing(active)) {
          await this.markStaleProcessingFailed(active.id);
        } else if (this.isOrphaned(active)) {
          this.logger.log(
            JSON.stringify({
              msg: 'ai_job.duplicate_suppressed',
              productId,
              jobId: active.id,
              status: active.status,
              action: 'redispatch',
            }),
          );
          return this.redispatch(active.id);
        } else {
          this.logger.log(
            JSON.stringify({
              msg: 'ai_job.duplicate_suppressed',
              productId,
              jobId: active.id,
              status: active.status,
            }),
          );
          return active;
        }
      }
    }

    const correlationId = randomUUID();
    const [created] = await this.repo.createJob({
      jobType: input.jobType,
      status: 'pending',
      priority: input.priority ?? 100,
      module: input.module,
      feature: input.feature,
      promptSlug: input.promptSlug ?? null,
      payload: {
        promptVersionId: input.promptVersionId,
        variables: input.variables ?? {},
        items: input.items ?? [],
        metadata: input.metadata ?? {},
      },
      totalItems,
      maxAttempts: input.maxAttempts ?? 3,
      scheduledAt: input.scheduledAt ?? null,
      correlationId,
      createdBy: input.userId ?? null,
      metadata: {
        ...(input.metadata ?? {}),
        stage: 'queued' satisfies AiJobStage,
        dispatchedAt: new Date().toISOString(),
      },
    });

    const payload: AiJobPayload = {
      jobId: created!.id,
      jobType: input.jobType,
      module: input.module,
      feature: input.feature,
      promptSlug: input.promptSlug,
      promptVersionId: input.promptVersionId,
      variables: input.variables,
      items: input.items,
      userId: input.userId,
      metadata: input.metadata,
    };

    await this.dispatch(payload);

    const [canonical] = await this.repo.findJobById(created!.id);
    return canonical ?? created!;
  }

  /** BullMQ or LocalExecutor — never blocks the caller on processJob. */
  private async dispatch(payload: AiJobPayload) {
    if (this.queue.enabled) {
      const bullJob = await this.queue.addJob(QUEUE_NAMES.AI, payload.jobType, payload, {
        priority: 100,
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
      });
      if (!bullJob) {
        this.logger.warn(
          JSON.stringify({
            msg: 'ai_job.enqueue_dropped',
            jobId: payload.jobId,
            jobType: payload.jobType,
          }),
        );
        await this.repo.updateJob(payload.jobId, {
          status: 'failed',
          error: 'Queue unavailable (Redis degraded or circuit open)',
          completedAt: new Date(),
          metadata: {
            ...(payload.metadata ?? {}),
            stage: 'failed' satisfies AiJobStage,
          },
        });
        throw new ServiceUnavailableException(
          'AI queue is unavailable. Check Redis, then Retry.',
        );
      }
      this.logger.log(
        JSON.stringify({
          msg: 'ai_job.dispatched',
          transport: 'bull',
          jobId: payload.jobId,
          jobType: payload.jobType,
        }),
      );
      this.scheduleExecutionWatchdog(payload);
      return;
    }

    this.logger.log(
      JSON.stringify({
        msg: 'ai_job.dispatched',
        transport: 'local',
        jobId: payload.jobId,
        jobType: payload.jobType,
      }),
    );
    this.enqueueLocal(payload);
    this.scheduleExecutionWatchdog(payload);
  }

  private enqueueLocal(payload: AiJobPayload) {
    this.localQueue.push(payload);
    this.pumpLocal();
  }

  private pumpLocal() {
    if (this.localRunning) return;
    this.localRunning = true;
    setImmediate(() => {
      void this.runLocalNext();
    });
  }

  private async runLocalNext() {
    try {
      while (this.localQueue.length > 0) {
        const payload = this.localQueue.shift()!;
        try {
          await this.processJob(payload);
        } catch (err) {
          this.logger.error(
            JSON.stringify({
              msg: 'ai_job.local_executor_error',
              jobId: payload.jobId,
              error: err instanceof Error ? err.message : String(err),
            }),
          );
        }
      }
    } finally {
      this.localRunning = false;
      if (this.localQueue.length > 0) this.pumpLocal();
    }
  }

  list(params: { status?: string; limit?: number; offset?: number }) {
    return this.repo.listJobs(params);
  }

  async get(id: string) {
    const [job] = await this.repo.findJobById(id);
    if (!job) throw new NotFoundException('AI job not found');
    return job;
  }

  async cancel(id: string) {
    const [job] = await this.repo.findJobById(id);
    if (!job) throw new NotFoundException('AI job not found');
    if (['completed', 'failed', 'cancelled', 'dead_letter', 'budget_reached'].includes(job.status)) {
      return job;
    }
    const [updated] = await this.repo.updateJob(id, {
      status: 'cancelled',
      completedAt: new Date(),
      metadata: {
        ...((job.metadata as Record<string, unknown>) ?? {}),
        stage: 'cancelled' satisfies AiJobStage,
      },
    });
    return updated;
  }

  private async setStage(jobId: string, existingMeta: Record<string, unknown> | null | undefined, stage: AiJobStage) {
    await this.repo.updateJob(jobId, {
      metadata: { ...(existingMeta ?? {}), stage },
    });
  }

  private async processJob(data: AiJobPayload) {
    const [existing] = await this.repo.findJobById(data.jobId);
    if (!existing || existing.status === 'cancelled') return;

    let job = existing;
    if (existing.status === 'pending' && !existing.startedAt) {
      const [claimed] = await this.repo.claimPendingJob(data.jobId);
      if (!claimed) return;
      job = claimed;
    } else if (existing.status !== 'processing') {
      return;
    }

    const attempts = (job.attempts ?? 0) + 1;
    const baseMeta = {
      ...((job.metadata as Record<string, unknown>) ?? {}),
      ...(data.metadata ?? {}),
    };
    await this.repo.updateJob(data.jobId, {
      attempts,
      metadata: { ...baseMeta, stage: 'generating_content' satisfies AiJobStage },
    });

    try {
      if (data.jobType === 'product_complete') {
        const productId = String(data.metadata?.productId ?? baseMeta.productId ?? '');
        if (!productId) throw new BadRequestException('product_complete missing productId');
        const started = Date.now();
        const written = await this.productComplete.generateComplete(productId, data.userId ?? '', {
          onStage: async (stage) => {
            await this.setStage(data.jobId, { ...baseMeta, productId }, stage);
          },
        });
        this.logger.log(
          JSON.stringify({
            msg: 'ai_job.completed',
            jobId: data.jobId,
            productId,
            durationMs: Date.now() - started,
            sections: (written as { written?: string[] })?.written ?? [],
            provider: (written as { provider?: string })?.provider ?? null,
            ok: true,
          }),
        );
        await this.repo.updateJob(data.jobId, {
          status: 'completed',
          progress: 100,
          processedItems: 1,
          result: written,
          completedAt: new Date(),
          metadata: { ...baseMeta, productId, stage: 'completed' satisfies AiJobStage },
        });
        return;
      }

      if (data.jobType === 'gateway_complete') {
        const result = await this.gateway.complete({
          module: data.module,
          feature: data.feature,
          promptSlug: data.promptSlug,
          promptVersionId: data.promptVersionId,
          variables: data.variables,
          userId: data.userId,
          metadata: data.metadata,
          correlationId: existing.correlationId ?? undefined,
        });
        await this.repo.updateJob(data.jobId, {
          status: 'completed',
          progress: 100,
          processedItems: 1,
          result: { output: result },
          completedAt: new Date(),
        });
        return;
      }

      if (data.jobType === BULK_ALT_JOB_TYPE) {
        if (!this.altRunner) throw new ServiceUnavailableException('Alt-text runner is not available');
        // The runner records progress and its own final status (completed,
        // cancelled, budget_reached or failed). The next chunk of the run is
        // queued only after this one ends, so chunks never run in parallel.
        const outcome = await this.altRunner.run(data, baseMeta);
        if (outcome.next) {
          const { productIds, ...meta } = outcome.next;
          await this.enqueue({
            jobType: BULK_ALT_JOB_TYPE,
            module: 'image',
            feature: 'alt_gallery',
            items: productIds.map((key) => ({ key, variables: {} })),
            maxAttempts: 1,
            metadata: meta as unknown as Record<string, unknown>,
            userId: data.userId,
          });
        }
        return;
      }

      if (data.jobType === AI_SYNC_BATCH_JOB_TYPE) {
        if (!this.syncBatchRunner) throw new ServiceUnavailableException('Batch runner is not available');
        // Like bulk alt text: the runner records its own status and the next chunk is queued after it ends.
        const outcome = await this.syncBatchRunner.run(data);
        if (outcome.next) {
          const { productIds, ...meta } = outcome.next;
          await this.enqueue({ jobType: AI_SYNC_BATCH_JOB_TYPE, module: data.module, feature: data.feature, items: productIds.map((key) => ({ key, variables: {} })), maxAttempts: 1, metadata: meta as unknown as Record<string, unknown>, userId: data.userId });
        }
        return;
      }

      if (data.jobType === 'bulk_seo_product_meta') {
        const fields = (data.metadata?.fields as SeoMetaField[] | undefined) ?? [
          'meta_title',
          'meta_description',
        ];
        const items = data.items ?? [];
        let processed = 0;
        let failed = 0;
        const outputs: Array<{ key: string; ok: boolean; error?: string; result?: unknown }> = [];

        for (const item of items) {
          const [current] = await this.repo.findJobById(data.jobId);
          if (current?.status === 'cancelled') return;

          try {
            const generated = await this.seoAi.generateProductMeta(item.key, fields, data.userId ?? '');
            processed += 1;
            outputs.push({ key: item.key, ok: true, result: generated });
          } catch (err) {
            failed += 1;
            outputs.push({
              key: item.key,
              ok: false,
              error: err instanceof Error ? err.message : 'Failed',
            });
          }

          const progress = Math.round(((processed + failed) / items.length) * 100);
          await this.repo.updateJob(data.jobId, {
            processedItems: processed,
            failedItems: failed,
            progress,
          });
        }

        const status = failed === 0 ? 'completed' : failed === items.length ? 'failed' : 'completed';
        await this.repo.updateJob(data.jobId, {
          status,
          progress: 100,
          result: { outputs },
          completedAt: new Date(),
          error: failed ? `${failed} of ${items.length} products failed` : null,
        });
        return;
      }

      const items = data.items ?? [];
      let processed = 0;
      let failed = 0;
      const outputs: Array<{ key: string; ok: boolean; result?: unknown; error?: string }> = [];

      for (const item of items) {
        const [current] = await this.repo.findJobById(data.jobId);
        if (current?.status === 'cancelled') return;

        try {
          const result = await this.gateway.complete({
            module: data.module,
            feature: data.feature,
            promptSlug: data.promptSlug,
            promptVersionId: data.promptVersionId,
            variables: item.variables,
            userId: data.userId,
            metadata: { ...(data.metadata ?? {}), itemKey: item.key },
          });
          processed += 1;
          outputs.push({ key: item.key, ok: true, result });
        } catch (err) {
          failed += 1;
          outputs.push({
            key: item.key,
            ok: false,
            error: err instanceof Error ? err.message : 'Failed',
          });
        }

        const progress = Math.round(((processed + failed) / items.length) * 100);
        await this.repo.updateJob(data.jobId, {
          processedItems: processed,
          failedItems: failed,
          progress,
        });
      }

      const status = failed === 0 ? 'completed' : failed === items.length ? 'failed' : 'completed';
      await this.repo.updateJob(data.jobId, {
        status,
        progress: 100,
        result: { outputs },
        completedAt: new Date(),
        error: failed ? `${failed} of ${items.length} items failed` : null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Job failed';
      const maxAttempts = existing.maxAttempts ?? 3;
      // Quota/billing/auth failures cannot succeed on retry: fail once, visibly,
      // and do not hand the job back to BullMQ to burn its remaining attempts.
      const permanent = classifyAiError(err).permanent;
      const deadLetter = permanent || attempts >= maxAttempts;
      // BullMQ re-runs the job after we rethrow, but processJob only accepts
      // 'pending'/'processing' rows — a 'failed' row made every retry a silent
      // no-op. With a live queue, put the row back to 'pending' so it is claimed.
      const retryViaQueue = !deadLetter && this.queue.enabled;
      await this.repo.updateJob(data.jobId, {
        status: deadLetter ? 'dead_letter' : retryViaQueue ? 'pending' : 'failed',
        ...(retryViaQueue ? { startedAt: null } : {}),
        error: message,
        deadLetterReason: deadLetter ? message : null,
        completedAt: deadLetter ? new Date() : null,
        metadata: {
          ...baseMeta,
          stage: (retryViaQueue ? 'queued' : 'failed') satisfies AiJobStage,
        },
      });
      if (!deadLetter) throw err;
    }
  }
}
