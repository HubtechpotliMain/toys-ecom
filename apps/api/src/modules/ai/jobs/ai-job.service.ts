import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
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
import type { CreateAiJobInput, AiJobPayload } from './ai-job.types';
import { ProductCompleteService } from '../services/product-complete.service';

@Injectable()
export class AiJobService implements OnModuleInit {
  private readonly logger = new Logger(AiJobService.name);

  constructor(
    private readonly repo: AiPlatformRepository,
    private readonly gateway: AiGatewayService,
    private readonly seoAi: SeoAiService,
    private readonly productComplete: ProductCompleteService,
    private readonly queue: QueueService,
    private readonly config: AppConfigService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'AiJobService', () => {
      this.queue.registerWorker<AiJobPayload>(
        QUEUE_NAMES.AI,
        async (job) => this.processJob(job.data),
        this.config.ai.jobConcurrency,
      );
    });
  }

  async enqueue(input: CreateAiJobInput) {
    const totalItems =
      input.jobType === 'bulk_prompt' || input.jobType === 'bulk_seo_product_meta'
        ? Math.max(input.items?.length ?? 0, 1)
        : 1;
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

    const correlationId = randomUUID();
    const [job] = await this.repo.createJob({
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
      metadata: input.metadata ?? {},
    });

    const payload: AiJobPayload = {
      jobId: job!.id,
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

    if (this.queue.enabled) {
      await this.queue.addJob(QUEUE_NAMES.AI, input.jobType, payload, {
        priority: input.priority ?? 100,
        attempts: input.maxAttempts ?? 3,
        backoff: { type: 'exponential', delay: 1000 },
      });
    } else {
      await this.processJob(payload);
    }

    return job;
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
    if (['completed', 'failed', 'cancelled', 'dead_letter'].includes(job.status)) {
      return job;
    }
    const [updated] = await this.repo.updateJob(id, {
      status: 'cancelled',
      completedAt: new Date(),
    });
    return updated;
  }

  private async processJob(data: AiJobPayload) {
    const [existing] = await this.repo.findJobById(data.jobId);
    if (!existing || existing.status === 'cancelled') return;

    const attempts = (existing.attempts ?? 0) + 1;
    await this.repo.updateJob(data.jobId, {
      status: 'processing',
      attempts,
      startedAt: existing.startedAt ?? new Date(),
    });

    try {
      if (data.jobType === 'product_complete') {
        const productId = String(data.metadata?.productId ?? '');
        if (!productId) throw new BadRequestException('product_complete missing productId');
        const started = Date.now();
        const written = await this.productComplete.generateComplete(productId, data.userId ?? '');
        this.logger.log(
          JSON.stringify({
            msg: 'ai_job.product_complete',
            jobId: data.jobId,
            productId,
            durationMs: Date.now() - started,
            ok: true,
          }),
        );
        await this.repo.updateJob(data.jobId, {
          status: 'completed',
          progress: 100,
          processedItems: 1,
          result: written,
          completedAt: new Date(),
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
      const deadLetter = attempts >= maxAttempts;
      await this.repo.updateJob(data.jobId, {
        status: deadLetter ? 'dead_letter' : 'failed',
        error: message,
        deadLetterReason: deadLetter ? message : null,
        completedAt: deadLetter ? new Date() : null,
      });
      if (!deadLetter) throw err;
    }
  }
}
