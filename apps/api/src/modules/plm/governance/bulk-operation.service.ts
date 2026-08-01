import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import type { BulkOperationType } from '@repo/types';
import type { GovernanceContext } from './governance.types';
import { PlmGovernanceRepository } from './plm-governance.repository';
import { ProductWorkflowService } from './product-workflow.service';
import { ProductPublishingService } from './product-publishing.service';
import { AdminNotificationService } from './admin-notification.service';
import { CatalogService } from '../../catalog/catalog.service';
import { PricingService } from '../../pricing/pricing.service';
import { InventoryService } from '../../inventory/inventory.service';
import { QueueService } from '../../../queue/queue.module';
import { ImportExportService } from '../intelligence/import-export.service';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';

interface BulkJobPayload extends Record<string, unknown> {
  bulkOperationId: string;
  operation: BulkOperationType;
  productIds: string[];
  params: Record<string, unknown>;
  ctx: GovernanceContext;
}

@Injectable()
export class BulkOperationService implements OnModuleInit {
  private readonly logger = new Logger(BulkOperationService.name);

  constructor(
    private readonly repo: PlmGovernanceRepository,
    private readonly workflow: ProductWorkflowService,
    private readonly publishing: ProductPublishingService,
    private readonly catalog: CatalogService,
    private readonly pricing: PricingService,
    private readonly inventory: InventoryService,
    private readonly notifications: AdminNotificationService,
    private readonly queue: QueueService,
    private readonly importExport: ImportExportService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'BulkOperationService', () => {
      this.queue.registerWorker<BulkJobPayload>(QUEUE_NAMES.BULK_OPS, async (job) => {
        await this.processJob(job.data);
      });
    });
  }

  async start(
    operation: BulkOperationType,
    productIds: string[],
    params: Record<string, unknown>,
    ctx: GovernanceContext,
  ) {
    if (!productIds.length) throw new BadRequestException('No products selected');
    const [op] = await this.repo.createBulkOperation({
      operationType: operation,
      status: 'pending',
      total: productIds.length,
      payload: { params },
      createdBy: ctx.adminUserId,
    });
    await this.repo.createBulkItems(
      productIds.map((entityId) => ({
        bulkOperationId: op!.id,
        entityType: 'product',
        entityId,
        status: 'pending',
      })),
    );
    if (this.queue.enabled) {
      await this.queue.addJob(QUEUE_NAMES.BULK_OPS, operation, {
        bulkOperationId: op!.id,
        operation,
        productIds,
        params,
        ctx,
      });
      await this.repo.updateBulkOperation(op!.id, { status: 'processing', startedAt: new Date() });
    } else {
      await this.processJob({ bulkOperationId: op!.id, operation, productIds, params, ctx });
    }
    return op;
  }

  private async processJob(data: BulkJobPayload) {
    let processed = 0;
    let failed = 0;
    const errors: Array<{ id: string; error: string }> = [];

    for (const productId of data.productIds) {
      try {
        await this.runSingle(data.operation, productId, data.params, data.ctx);
        processed += 1;
        const items = await this.repo.listBulkItems(data.bulkOperationId);
        const item = items.find((i) => i.entityId === productId);
        if (item) await this.repo.updateBulkItem(item.id, { status: 'completed' });
      } catch (e) {
        failed += 1;
        const msg = e instanceof Error ? e.message : 'Failed';
        errors.push({ id: productId, error: msg });
        const items = await this.repo.listBulkItems(data.bulkOperationId);
        const item = items.find((i) => i.entityId === productId);
        if (item) await this.repo.updateBulkItem(item.id, { status: 'failed', errorMessage: msg });
      }
      await this.repo.updateBulkOperation(data.bulkOperationId, { processed, failed });
    }

    const status = failed === 0 ? 'completed' : failed === data.productIds.length ? 'failed' : 'completed_with_errors';
    await this.repo.updateBulkOperation(data.bulkOperationId, {
      status,
      completedAt: new Date(),
      resultReport: { errors },
    });
    await this.notifications.notifyAdmin(data.ctx.adminUserId, {
      type: 'bulk_completed',
      title: 'Bulk operation completed',
      message: `${data.operation}: ${processed} succeeded, ${failed} failed`,
      linkUrl: '/bulk-operations',
    });
  }

  private async runSingle(
    operation: BulkOperationType,
    productId: string,
    params: Record<string, unknown>,
    ctx: GovernanceContext,
  ) {
    switch (operation) {
      case 'publish':
        await this.publishing.publishNow(productId, ctx);
        break;
      case 'archive':
        await this.workflow.archive(productId, ctx);
        break;
      case 'restore':
        await this.publishing.restore(productId, ctx);
        break;
      case 'delete':
        await this.publishing.softDelete(productId, ctx);
        break;
      case 'status_change': {
        const status = String(params.status ?? '');
        await this.repo.updateProduct(productId, { status } as never);
        break;
      }
      case 'category':
        await this.catalog.updateProduct(productId, { categoryId: String(params.categoryId ?? '') });
        break;
      case 'brand':
        await this.catalog.updateProduct(productId, { brandId: (params.brandId as string | null) ?? null });
        break;
      case 'pricing': {
        const product = await this.catalog.getProductView(productId);
        const vid = product.variants[0]?.id;
        if (vid) {
          await this.pricing.bulkUpdateVariantPricing(
            [{ variantId: vid, price: params.price ? String(params.price) : undefined }],
            ctx.adminUserId,
          );
        }
        break;
      }
      case 'inventory_adjust': {
        const change = Number(params.change ?? 0);
        const product = await this.catalog.getProductView(productId);
        const vid = product.variants[0]?.id;
        if (vid) await this.inventory.adjustStock(vid, change, 'bulk_adjustment', 'Bulk operation', ctx.adminUserId);
        break;
      }
      case 'export_csv': {
        await this.importExport.startExport(params.filters as Record<string, unknown> ?? {}, [productId], ctx);
        break;
      }
      case 'import_csv':
        throw new BadRequestException('Use POST /admin/plm/import for CSV import jobs');
      default:
        throw new BadRequestException(`Unsupported bulk operation: ${operation}`);
    }
  }

  async get(id: string) {
    const [op] = await this.repo.getBulkOperation(id);
    if (!op) throw new NotFoundException('Bulk operation not found');
    const items = await this.repo.listBulkItems(id);
    return { ...op, items };
  }

  reportCsv(id: string) {
    return this.get(id).then((op) => {
      const lines = ['entity_id,status,error'];
      for (const item of op.items) {
        lines.push(`${item.entityId},${item.status},"${(item.errorMessage ?? '').replace(/"/g, '""')}"`);
      }
      return lines.join('\n');
    });
  }
}
