import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import type { ImportExportJob, ImportPreviewResponse } from '@repo/types';
import { importExportJobs } from '@repo/database';
import { ImportExportRepository } from './import-export.repository';
import { CatalogService } from '../../catalog/catalog.service';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { AuditService } from '../../audit/audit.service';
import type { GovernanceContext } from '../governance/governance.types';

const PRODUCT_COLUMNS = ['name', 'slug', 'sku', 'description', 'short_description', 'base_price', 'mrp', 'category_id', 'brand_id', 'status', 'meta_title', 'meta_description'] as const;

interface ImportJobPayload extends Record<string, unknown> {
  jobId: string;
  ctx: GovernanceContext;
}

@Injectable()
export class ImportExportService implements OnModuleInit {
  private readonly logger = new Logger(ImportExportService.name);
  private staging = new Map<string, Array<Record<string, string>>>();

  constructor(
    private readonly repo: ImportExportRepository,
    private readonly catalog: CatalogService,
    private readonly queue: QueueService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'ImportExportService', () => {
      this.queue.registerWorker<ImportJobPayload>(QUEUE_NAMES.PRODUCT_IMPORT, async (job) => {
        await this.executeImport(job.data.jobId, job.data.ctx);
      });
    });
  }

  private mapJob(row: typeof importExportJobs.$inferSelect): ImportExportJob {
    return {
      id: row.id,
      jobType: row.jobType as ImportExportJob['jobType'],
      format: row.format as ImportExportJob['format'],
      status: row.status as ImportExportJob['status'],
      fileKey: row.fileKey,
      columnMapping: (row.columnMapping ?? {}) as Record<string, string>,
      filters: (row.filters ?? {}) as Record<string, unknown>,
      totalRows: row.totalRows,
      processed: row.processed,
      failed: row.failed,
      errorReport: (row.errorReport ?? []) as ImportExportJob['errorReport'],
      rollbackSnapshotId: row.rollbackSnapshotId,
      createdBy: row.createdBy,
      startedAt: row.startedAt?.toISOString() ?? null,
      completedAt: row.completedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async startImport(fileContent: string, format: 'csv' | 'xlsx' | 'json', ctx: GovernanceContext) {
    if (format !== 'csv') throw new BadRequestException('Only CSV import is supported currently');
    const rows = parse(fileContent, { columns: true, skip_empty_lines: true, trim: true }) as Array<Record<string, string>>;
    const [job] = await this.repo.create({
      jobType: 'import',
      format,
      status: 'pending',
      totalRows: rows.length,
      createdBy: ctx.adminUserId,
    });
    this.staging.set(job!.id, rows);
    await this.audit.log({
      adminUserId: ctx.adminUserId,
      action: 'import_started',
      entityType: 'import_export_job',
      entityId: job!.id,
      newValues: { totalRows: rows.length },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      module: 'plm',
    } as never);
    return this.mapJob(job!);
  }

  async setColumnMapping(jobId: string, mapping: Record<string, string>) {
    const [job] = await this.repo.get(jobId);
    if (!job) throw new NotFoundException('Import job not found');
    const [updated] = await this.repo.update(jobId, { columnMapping: mapping, status: 'mapping' });
    return this.mapJob(updated!);
  }

  async preview(jobId: string): Promise<ImportPreviewResponse> {
    const [job] = await this.repo.get(jobId);
    if (!job) throw new NotFoundException('Import job not found');
    const rows = this.staging.get(jobId) ?? [];
    const mapping = (job.columnMapping ?? {}) as Record<string, string>;
    const preview = rows.slice(0, 50).map((row, idx) => {
      const data: Record<string, string> = {};
      const errors: string[] = [];
      for (const col of PRODUCT_COLUMNS) {
        const src = mapping[col] ?? col;
        data[col] = row[src] ?? '';
      }
      if (!data.name?.trim()) errors.push('Name is required');
      if (!data.slug?.trim()) errors.push('Slug is required');
      if (data.base_price && Number.isNaN(Number(data.base_price))) errors.push('Invalid base_price');
      return { row: idx + 1, data, valid: errors.length === 0, errors };
    });
    await this.repo.update(jobId, { status: 'previewing' });
    return {
      jobId,
      totalRows: rows.length,
      preview,
      validCount: preview.filter((p) => p.valid).length,
      errorCount: preview.filter((p) => !p.valid).length,
    };
  }

  async executeImport(jobId: string, ctx: GovernanceContext) {
    const [job] = await this.repo.get(jobId);
    if (!job) throw new NotFoundException('Import job not found');
    const rows = this.staging.get(jobId) ?? [];
    const mapping = (job.columnMapping ?? {}) as Record<string, string>;
    let processed = 0;
    let failed = 0;
    const errorReport: Array<{ row: number; field?: string; message: string }> = [];

    await this.repo.update(jobId, { status: 'processing', startedAt: new Date() });

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      try {
        const data: Record<string, string> = {};
        for (const col of PRODUCT_COLUMNS) {
          const src = mapping[col] ?? col;
          data[col] = row[src] ?? '';
        }
        if (!data.name || !data.slug) throw new Error('Name and slug required');
        const exists = await this.catalog.slugExists(data.slug);
        if (exists) throw new Error(`Duplicate slug: ${data.slug}`);
        await this.catalog.createProduct({
          name: data.name,
          slug: data.slug,
          description: data.description || data.short_description || '',
          shortDescription: data.short_description || '',
          basePrice: data.base_price || '0',
          categoryId: data.category_id || undefined,
          brandId: data.brand_id || undefined,
          metaTitle: data.meta_title || undefined,
          metaDescription: data.meta_description || undefined,
        });
        processed += 1;
      } catch (e) {
        failed += 1;
        errorReport.push({ row: i + 1, message: e instanceof Error ? e.message : 'Failed' });
      }
      await this.repo.update(jobId, { processed, failed, errorReport });
    }

    const status = failed === 0 ? 'completed' : failed === rows.length ? 'failed' : 'completed_with_errors';
    await this.repo.update(jobId, { status, completedAt: new Date() });
    this.staging.delete(jobId);
    await this.audit.log({
      adminUserId: ctx.adminUserId,
      action: 'import_completed',
      entityType: 'import_export_job',
      entityId: jobId,
      newValues: { processed, failed },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      module: 'plm',
    } as never);
    const [final] = await this.repo.get(jobId);
    return this.mapJob(final!);
  }

  async enqueueImport(jobId: string, ctx: GovernanceContext) {
    if (this.queue.enabled) {
      await this.queue.addJob(QUEUE_NAMES.PRODUCT_IMPORT, 'import', { jobId, ctx });
    } else {
      await this.executeImport(jobId, ctx);
    }
    return this.getJob(jobId);
  }

  async getJob(id: string) {
    const [job] = await this.repo.get(id);
    if (!job) throw new NotFoundException('Job not found');
    return this.mapJob(job);
  }

  async listJobs(createdBy?: string) {
    const rows = await this.repo.list(createdBy);
    return rows.map((r) => this.mapJob(r));
  }

  async startExport(filters: Record<string, unknown>, productIds: string[] | undefined, ctx: GovernanceContext) {
    const products = productIds?.length
      ? await Promise.all(productIds.map((id) => this.catalog.getProductView(id).catch(() => null)))
      : [];
    const rows = products.filter(Boolean).map((p) => ({
      name: p!.general.name,
      slug: p!.slug,
      description: p!.general.description ?? '',
      short_description: p!.general.shortDescription ?? '',
      base_price: p!.pricing.sellingPrice ?? '',
      category_id: p!.general.category?.id ?? '',
      brand_id: p!.general.brand?.id ?? '',
      status: p!.status ?? 'draft',
      meta_title: p!.seo?.metaTitle ?? '',
      meta_description: p!.seo?.metaDescription ?? '',
    }));
    const csv = stringify(rows, { header: true });
    const [job] = await this.repo.create({
      jobType: 'export',
      format: 'csv',
      status: 'completed',
      filters,
      totalRows: rows.length,
      processed: rows.length,
      fileKey: `export-${Date.now()}.csv`,
      createdBy: ctx.adminUserId,
      completedAt: new Date(),
    });
    this.staging.set(`export:${job!.id}`, [{ content: csv } as never]);
    await this.audit.log({
      adminUserId: ctx.adminUserId,
      action: 'export_completed',
      entityType: 'import_export_job',
      entityId: job!.id,
      newValues: { totalRows: rows.length },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      module: 'plm',
    } as never);
    return { job: this.mapJob(job!), csv };
  }

  getExportCsv(jobId: string) {
    const staged = this.staging.get(`export:${jobId}`);
    return (staged?.[0] as { content?: string } | undefined)?.content ?? '';
  }

  getTemplate() {
    const header = PRODUCT_COLUMNS.join(',');
    return `${header}\nSample Toy, sample-toy,SKU001,Long description,Short desc,499,599,,,draft,SEO Title,SEO Description`;
  }
}
