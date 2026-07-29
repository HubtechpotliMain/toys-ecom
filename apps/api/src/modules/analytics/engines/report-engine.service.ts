import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { Inject } from '@nestjs/common';
import {
  analyticsExportJobs,
  analyticsReportDefinitions,
  analyticsSavedReports,
  analyticsScheduledReports,
  createDatabase,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { AnalyticsCommerceQueryService } from './analytics-commerce-query.service';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { AnalyticsEventGatewayService } from '../events/analytics-event-gateway.service';

export type ReportRunParams = {
  days?: number;
  from?: string;
  to?: string;
  limit?: number;
  filters?: Record<string, unknown>;
};

/** Phase 15.3 — config-driven report builder (no hardcoded report logic) */
@Injectable()
export class ReportEngineService implements OnModuleInit {
  private readonly logger = new Logger(ReportEngineService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly commerce: AnalyticsCommerceQueryService,
    private readonly queue: QueueService,
    private readonly gateway: AnalyticsEventGatewayService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'ReportEngineService', () => {
      this.gateway.registerExportHandler((id) => this.processExportJob(id));
    });
  }

  private get db() {
    return this.drizzle.db;
  }

  listDefinitions() {
    return this.db
      .select()
      .from(analyticsReportDefinitions)
      .where(eq(analyticsReportDefinitions.isActive, true))
      .orderBy(analyticsReportDefinitions.name);
  }

  async getDefinition(idOrSlug: string) {
    const bySlug = await this.db
      .select()
      .from(analyticsReportDefinitions)
      .where(eq(analyticsReportDefinitions.slug, idOrSlug))
      .limit(1);
    if (bySlug[0]) return bySlug[0];
    const byId = await this.db
      .select()
      .from(analyticsReportDefinitions)
      .where(eq(analyticsReportDefinitions.id, idOrSlug))
      .limit(1);
    if (!byId[0]) throw new NotFoundException('Report definition not found');
    return byId[0];
  }

  async createDefinition(data: {
    slug: string;
    name: string;
    description?: string;
    config: Record<string, unknown>;
    createdBy?: string;
  }) {
    const [row] = await this.db
      .insert(analyticsReportDefinitions)
      .values({
        slug: data.slug,
        name: data.name,
        description: data.description,
        config: data.config,
        createdBy: data.createdBy,
        isSystem: false,
      })
      .returning();
    return row;
  }

  async updateDefinition(id: string, data: Partial<{ name: string; description: string; config: Record<string, unknown>; isActive: boolean }>) {
    const [row] = await this.db
      .update(analyticsReportDefinitions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(analyticsReportDefinitions.id, id))
      .returning();
    if (!row) throw new NotFoundException('Report definition not found');
    return row;
  }

  /** Execute a report from its config */
  async run(idOrSlug: string, params: ReportRunParams = {}) {
    const def = await this.getDefinition(idOrSlug);
    const config = (def.config ?? {}) as {
      metrics?: string[];
      dimensions?: string[];
      defaultRangeDays?: number;
      limit?: number;
      visualization?: string;
    };
    const days = params.days ?? config.defaultRangeDays ?? 30;
    const limit = params.limit ?? config.limit ?? 50;
    const dimension = config.dimensions?.[0] ?? 'date';

    let rows: Array<Record<string, unknown>> = [];
    switch (dimension) {
      case 'category':
        rows = (await this.commerce.salesByCategory(days, limit)).map((r) => ({
          category: r.name,
          revenue: r.revenue,
          units: r.units,
        }));
        break;
      case 'brand':
        rows = (await this.commerce.salesByBrand(days, limit)).map((r) => ({
          brand: r.name,
          revenue: r.revenue,
          units: r.units,
        }));
        break;
      case 'product':
        rows = (await this.commerce.topProducts(days, limit)).map((r) => ({
          product: r.name,
          productId: r.productId,
          revenue: r.revenue,
          units: r.units,
        }));
        break;
      case 'date':
      default: {
        if (config.metrics?.includes('customers') && !config.metrics.includes('revenue')) {
          rows = (await this.commerce.customerAcquisitionSeries(days)).map((r) => ({
            date: r.date,
            customers: r.customers,
          }));
        } else {
          rows = (await this.commerce.revenueSeries(days)).map((r) => ({
            date: r.date,
            revenue: r.revenue,
            orders: r.orders,
            aov: r.orders > 0 ? (Number(r.revenue) / r.orders).toFixed(2) : '0',
          }));
        }
        break;
      }
    }

    // Funnel overlay from metrics when requested
    if (config.visualization === 'funnel' || def.slug === 'product-funnel') {
      const kpis = await this.commerce.executiveKpis(days);
      const viewed = await this.commerce.mostViewed(days, 100);
      const views = viewed.reduce((s, r) => s + Number(r.views), 0);
      const carts = viewed.reduce((s, r) => s + Number(r.addToCarts), 0);
      rows = [
        { step: 'views', count: views },
        { step: 'add_to_cart', count: carts },
        { step: 'orders', count: kpis.orders },
      ];
    }

    return {
      definition: {
        id: def.id,
        slug: def.slug,
        name: def.name,
        config,
      },
      params: { days, limit },
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
      generatedAt: new Date().toISOString(),
    };
  }

  // ─── Saved reports ─────────────────────────────────────────────────────────

  async listSaved(adminUserId: string) {
    return this.db
      .select()
      .from(analyticsSavedReports)
      .where(eq(analyticsSavedReports.adminUserId, adminUserId))
      .orderBy(desc(analyticsSavedReports.updatedAt));
  }

  async saveReport(data: {
    reportDefinitionId: string;
    name: string;
    adminUserId: string;
    params?: Record<string, unknown>;
  }) {
    const [row] = await this.db
      .insert(analyticsSavedReports)
      .values({
        reportDefinitionId: data.reportDefinitionId,
        name: data.name,
        adminUserId: data.adminUserId,
        params: data.params ?? {},
      })
      .returning();
    return row;
  }

  async deleteSaved(id: string, adminUserId: string) {
    await this.db
      .delete(analyticsSavedReports)
      .where(and(eq(analyticsSavedReports.id, id), eq(analyticsSavedReports.adminUserId, adminUserId)));
    return { deleted: true };
  }

  // ─── Scheduled reports ─────────────────────────────────────────────────────

  listScheduled() {
    return this.db
      .select()
      .from(analyticsScheduledReports)
      .orderBy(desc(analyticsScheduledReports.createdAt));
  }

  async createSchedule(data: {
    reportDefinitionId: string;
    name: string;
    cronExpression?: string;
    timezone?: string;
    format?: string;
    recipients?: unknown;
    params?: Record<string, unknown>;
    createdBy?: string;
  }) {
    const nextRunAt = new Date(Date.now() + 7 * 86400000);
    const [row] = await this.db
      .insert(analyticsScheduledReports)
      .values({
        reportDefinitionId: data.reportDefinitionId,
        name: data.name,
        cronExpression: data.cronExpression ?? '0 8 * * 1',
        timezone: data.timezone ?? 'Asia/Kolkata',
        format: data.format ?? 'csv',
        recipients: data.recipients ?? [],
        params: data.params ?? {},
        createdBy: data.createdBy,
        nextRunAt,
      })
      .returning();
    return row;
  }

  async updateSchedule(id: string, data: Partial<{ isActive: boolean; cronExpression: string; recipients: unknown; params: Record<string, unknown>; name: string }>) {
    const [row] = await this.db
      .update(analyticsScheduledReports)
      .set({ ...data, updatedAt: new Date() } as never)
      .where(eq(analyticsScheduledReports.id, id))
      .returning();
    if (!row) throw new NotFoundException('Scheduled report not found');
    return row;
  }

  // ─── Export center ─────────────────────────────────────────────────────────

  listExports(limit = 50) {
    return this.db
      .select()
      .from(analyticsExportJobs)
      .orderBy(desc(analyticsExportJobs.createdAt))
      .limit(limit);
  }

  async createExportJob(data: {
    reportDefinitionId?: string;
    format?: string;
    params?: Record<string, unknown>;
    requestedBy?: string;
  }) {
    if (!data.reportDefinitionId) {
      throw new BadRequestException('reportDefinitionId is required');
    }
    const [job] = await this.db
      .insert(analyticsExportJobs)
      .values({
        reportDefinitionId: data.reportDefinitionId,
        format: data.format ?? 'csv',
        status: 'pending',
        params: data.params ?? {},
        requestedBy: data.requestedBy,
      })
      .returning();

    const enqueued = await this.queue.addJob(QUEUE_NAMES.ANALYTICS, 'export-report', {
      exportJobId: job!.id,
    });
    if (!enqueued) {
      await this.processExportJob(job!.id);
    }
    return job;
  }

  async processExportJob(exportJobId: string) {
    const [job] = await this.db
      .select()
      .from(analyticsExportJobs)
      .where(eq(analyticsExportJobs.id, exportJobId))
      .limit(1);
    if (!job) return;

    try {
      await this.db
        .update(analyticsExportJobs)
        .set({ status: 'processing', updatedAt: new Date() })
        .where(eq(analyticsExportJobs.id, exportJobId));

      const result = await this.run(job.reportDefinitionId!, (job.params ?? {}) as ReportRunParams);
      const csv = this.toCsv(result.columns, result.rows);

      await this.db
        .update(analyticsExportJobs)
        .set({
          status: 'completed',
          completedAt: new Date(),
          resultMeta: {
            rowCount: result.rows.length,
            columns: result.columns,
            csvPreview: csv.slice(0, 2000),
            csv,
            definitionSlug: result.definition.slug,
          },
          updatedAt: new Date(),
        })
        .where(eq(analyticsExportJobs.id, exportJobId));
    } catch (err) {
      await this.db
        .update(analyticsExportJobs)
        .set({
          status: 'failed',
          errorMessage: String(err),
          updatedAt: new Date(),
        })
        .where(eq(analyticsExportJobs.id, exportJobId));
    }
  }

  async getExport(id: string) {
    const [job] = await this.db.select().from(analyticsExportJobs).where(eq(analyticsExportJobs.id, id)).limit(1);
    if (!job) throw new NotFoundException('Export job not found');
    return job;
  }

  toCsv(columns: string[], rows: Array<Record<string, unknown>>) {
    const escape = (v: unknown) => {
      const s = v == null ? '' : String(v);
      if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const header = columns.map(escape).join(',');
    const body = rows.map((r) => columns.map((c) => escape(r[c])).join(',')).join('\n');
    return `${header}\n${body}`;
  }
}
