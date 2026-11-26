import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminOnly, Public, OptionalAuth, RequirePermissions } from '../../common/decorators';
import { ClientPlatform, CurrentUser, GuestId, type JwtPayload } from '../../common/decorators/current-user.decorator';
import { AnalyticsService } from './analytics.service';
import { AnalyticsRepository } from './analytics.repository';
import { AnalyticsEventGatewayService } from './events/analytics-event-gateway.service';
import { MetricRegistryService } from './engines/metric-registry.service';
import { DashboardEngineService } from './engines/dashboard-engine.service';
import { ReportEngineService } from './engines/report-engine.service';
import { ForecastEngineService } from './engines/forecast-engine.service';
import { KpiRollupService } from './engines/kpi-rollup.service';
import { AiInsightsEngineService } from './engines/ai-insights-engine.service';
import { AlertEngineService } from './engines/alert-engine.service';
import { AggregationEngineService } from './engines/aggregation-engine.service';
import { AlertNotifyService } from './engines/alert-notify.service';
import { storedProperties } from './discovery-events';
import { TrackEventBatchDto, TrackEventDto } from './dto/track-event.dto';

@ApiTags('analytics')
@Controller()
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly repo: AnalyticsRepository,
    private readonly gateway: AnalyticsEventGatewayService,
    private readonly metrics: MetricRegistryService,
    private readonly dashboards: DashboardEngineService,
    private readonly reports: ReportEngineService,
    private readonly forecasts: ForecastEngineService,
    private readonly rollup: KpiRollupService,
    private readonly insights: AiInsightsEngineService,
    private readonly alerts: AlertEngineService,
    private readonly aggregation: AggregationEngineService,
    private readonly alertNotify: AlertNotifyService,
  ) {}

  // ─── Public ingest (15.1) ──────────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Post('analytics/events')
  track(
    @Body() dto: TrackEventDto,
    @CurrentUser() user?: JwtPayload,
    @ClientPlatform() platform?: 'web' | 'ios' | 'android',
  ) {
    return this.gateway.publish({
      ...dto,
      // From the session, never from the body (see trackBatch).
      userId: user?.sub,
      properties: storedProperties(dto.eventName, dto.properties),
      sourceModule: dto.sourceModule ?? platform ?? 'web',
    });
  }

  @Public()
  @OptionalAuth()
  @Post('analytics/events/batch')
  trackBatch(
    @Body() dto: TrackEventBatchDto,
    @CurrentUser() user?: JwtPayload,
    @ClientPlatform() platform?: 'web' | 'ios' | 'android',
    @GuestId() guestId?: string,
  ) {
    return this.gateway.publishBatch(
      dto.events.map((e) => ({
        ...e,
        // Who did it comes from the session, never from the request body: a
        // public endpoint must not let a caller file events under someone else's account.
        userId: user?.sub,
        // The storefront proxy adds the visitor's anonymous guest id as a
        // header; using it here ties a visit's events to the guest's cart and
        // order without the browser having to send any identifier itself.
        anonymousId: e.anonymousId ?? guestId?.slice(0, 100),
        // Discovery events are cut down to ids, positions and counts before anything is stored.
        properties: storedProperties(e.eventName, e.properties),
        sourceModule: e.sourceModule ?? platform ?? 'web',
      })),
    );
  }

  // ─── Admin overview / legacy ───────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/dashboard')
  legacyDashboard() {
    return this.analytics.getDashboardStats();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/overview')
  overview(@Query('days') days?: string) {
    return this.repo.overviewStats(days ? Number(days) : 7);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/events')
  events(
    @Query('limit') limit?: string,
    @Query('eventName') eventName?: string,
    @Query('sourceModule') sourceModule?: string,
  ) {
    return this.repo.listEvents({
      limit: limit ? Number(limit) : 50,
      eventName,
      sourceModule,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/metrics')
  listMetrics() {
    return this.metrics.listMetrics();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/catalog')
  catalog() {
    return { events: this.metrics.listCatalog() };
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Post('admin/analytics/events')
  adminTrack(@Body() dto: TrackEventDto) {
    return this.gateway.publish({ ...dto, sourceModule: dto.sourceModule ?? 'admin' });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/rollup')
  runRollup(@Body() body?: { date?: string }) {
    return this.rollup.runDaily(body?.date);
  }

  // ─── Phase 15.2 Dashboards ─────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/dashboards')
  listDashboards() {
    return this.dashboards.list();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/dashboards/:slug')
  getDashboard(@Param('slug') slug: string, @Query('days') days?: string) {
    return this.dashboards.resolve(slug, days ? Number(days) : 30);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/kpis')
  kpis(@Query('from') from?: string, @Query('to') to?: string, @Query('keys') keys?: string) {
    const toDate = to ?? new Date().toISOString().slice(0, 10);
    const fromDate = from ?? new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    return this.repo.listKpis({
      from: fromDate,
      to: toDate,
      keys: keys ? keys.split(',').map((k) => k.trim()).filter(Boolean) : undefined,
    });
  }

  // ─── Phase 15.3 Reports ────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/reports')
  listReports() {
    return this.reports.listDefinitions();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Post('admin/analytics/reports')
  createReport(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.reports.createDefinition({
      slug: String(body.slug),
      name: String(body.name),
      description: body.description ? String(body.description) : undefined,
      config: (body.config as Record<string, unknown>) ?? {},
      createdBy: admin.sub,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/reports/:idOrSlug')
  getReport(@Param('idOrSlug') idOrSlug: string) {
    return this.reports.getDefinition(idOrSlug);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Patch('admin/analytics/reports/:id')
  updateReport(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.reports.updateDefinition(id, body as never);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Post('admin/analytics/reports/:idOrSlug/run')
  runReport(@Param('idOrSlug') idOrSlug: string, @Body() body?: Record<string, unknown>) {
    return this.reports.run(idOrSlug, {
      days: body?.days ? Number(body.days) : undefined,
      limit: body?.limit ? Number(body.limit) : undefined,
      filters: (body?.filters as Record<string, unknown>) ?? undefined,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/saved-reports')
  listSaved(@CurrentUser() admin: JwtPayload) {
    return this.reports.listSaved(admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Post('admin/analytics/saved-reports')
  saveReport(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.reports.saveReport({
      reportDefinitionId: String(body.reportDefinitionId),
      name: String(body.name),
      adminUserId: admin.sub,
      params: (body.params as Record<string, unknown>) ?? {},
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Delete('admin/analytics/saved-reports/:id')
  deleteSaved(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.reports.deleteSaved(id, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/scheduled-reports')
  listScheduled() {
    return this.reports.listScheduled();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/scheduled-reports')
  createScheduled(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.reports.createSchedule({
      reportDefinitionId: String(body.reportDefinitionId),
      name: String(body.name),
      cronExpression: body.cronExpression ? String(body.cronExpression) : undefined,
      timezone: body.timezone ? String(body.timezone) : undefined,
      format: body.format ? String(body.format) : undefined,
      recipients: body.recipients,
      params: (body.params as Record<string, unknown>) ?? {},
      createdBy: admin.sub,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Patch('admin/analytics/scheduled-reports/:id')
  updateScheduled(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.reports.updateSchedule(id, body as never);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:export')
  @Get('admin/analytics/export')
  listExports() {
    return this.reports.listExports();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:export')
  @Post('admin/analytics/export')
  createExport(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.reports.createExportJob({
      reportDefinitionId: body.reportDefinitionId ? String(body.reportDefinitionId) : undefined,
      format: body.format ? String(body.format) : 'csv',
      params: (body.params as Record<string, unknown>) ?? {},
      requestedBy: admin.sub,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:export')
  @Get('admin/analytics/export/:id')
  getExport(@Param('id') id: string) {
    return this.reports.getExport(id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:export')
  @Get('admin/analytics/export/:id/download')
  async downloadExport(@Param('id') id: string, @Res() res: Response) {
    const job = await this.reports.getExport(id);
    const meta = (job.resultMeta ?? {}) as { csv?: string; definitionSlug?: string };
    if (job.status !== 'completed' || !meta.csv) {
      res.status(409).json({ success: false, error: { message: 'Export not ready' } });
      return;
    }
    const filename = `${meta.definitionSlug ?? 'report'}-${id.slice(0, 8)}.csv`;
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(meta.csv);
  }

  // ─── Phase 15.4 Forecasts ──────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/forecast')
  listForecasts(@Query('limit') limit?: string) {
    return this.forecasts.list(limit ? Number(limit) : 20);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/forecast/latest/:type')
  latestForecast(@Param('type') type: 'revenue' | 'demand' | 'inventory' | 'sales') {
    return this.forecasts.latest(type);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/forecast/:id')
  getForecast(@Param('id') id: string) {
    return this.forecasts.get(id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/forecast')
  generateForecast(@Body() body: Record<string, unknown>) {
    return this.forecasts.generate({
      forecastType: (body.forecastType as 'revenue' | 'demand' | 'inventory' | 'sales') ?? 'revenue',
      horizonDays: body.horizonDays ? Number(body.horizonDays) : 30,
      historyDays: body.historyDays ? Number(body.historyDays) : 90,
      brandId: body.brandId ? String(body.brandId) : undefined,
    });
  }

  // ─── Phase 15.5 AI Insights ────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/insights')
  listInsights(@Query('limit') limit?: string) {
    return this.insights.list(limit ? Number(limit) : 30);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/insights/:id')
  getInsight(@Param('id') id: string) {
    return this.insights.get(id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Post('admin/analytics/insights')
  generateInsight(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.insights.generate({
      insightType:
        (body.insightType as
          | 'executive_summary'
          | 'revenue'
          | 'customer'
          | 'marketing'
          | 'inventory') ?? 'executive_summary',
      days: body.days ? Number(body.days) : 30,
      generatedBy: admin.sub,
      brandId: body.brandId ? String(body.brandId) : undefined,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Post('admin/analytics/insights/:id/feedback')
  insightFeedback(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.insights.submitFeedback(
      id,
      (body.feedback as 'useful' | 'not_useful' | 'inaccurate') ?? 'useful',
      body.note ? String(body.note) : undefined,
    );
  }

  // ─── Phase 15.6 Alerts & Performance ───────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/alerts/rules')
  listAlertRules(@Query('activeOnly') activeOnly?: string) {
    return this.alerts.listRules(activeOnly === 'true');
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Patch('admin/analytics/alerts/rules/:id')
  updateAlertRule(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.alerts.updateRule(id, body as never);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/alerts')
  listAlerts(@Query('status') status?: string, @Query('limit') limit?: string) {
    return this.alerts.listEvents({
      status,
      limit: limit ? Number(limit) : 50,
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:write')
  @Post('admin/analytics/alerts/:id/acknowledge')
  acknowledgeAlert(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.alerts.acknowledge(id, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/alerts/:id/resolve')
  resolveAlert(@Param('id') id: string) {
    return this.alerts.resolve(id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/alerts/evaluate')
  evaluateAlerts() {
    return this.alerts.evaluateAll();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/aggregate')
  runAggregate(@Body() body?: { days?: number }) {
    return this.aggregation.runIncremental(body?.days ?? 7);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/performance')
  performance() {
    return this.aggregation.performanceStatus();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/aggregation-runs')
  aggregationRuns(@Query('limit') limit?: string) {
    return this.aggregation.listRuns(limit ? Number(limit) : 30);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/partitions/ensure')
  ensurePartitions(@Body() body?: { monthsAhead?: number }) {
    return this.aggregation.ensurePartitions(body?.monthsAhead ?? 3);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:read')
  @Get('admin/analytics/alerts/channels')
  listAlertChannels() {
    return this.alertNotify.listChannels();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('analytics:manage')
  @Post('admin/analytics/alerts/channels')
  createAlertChannel(@Body() body: Record<string, unknown>) {
    return this.alertNotify.createChannel({
      channel: (body.channel as 'email' | 'whatsapp') ?? 'email',
      target: String(body.target ?? ''),
      minSeverity: body.minSeverity ? String(body.minSeverity) : 'warning',
      isActive: body.isActive !== false,
    });
  }
}
