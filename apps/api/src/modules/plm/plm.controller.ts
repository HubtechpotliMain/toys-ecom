import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { bulkOperationTypes, plmSearchQuerySchema, plmStepSchema } from '@repo/types';
import { PlmService } from './plm.service';
import { RbacService } from '../rbac/rbac.service';
import type { GovernanceContext } from './governance/governance.types';

@ApiTags('plm')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/plm')
export class PlmController {
  constructor(
    private readonly plm: PlmService,
    private readonly rbac: RbacService,
  ) {}

  private async ctx(admin: JwtPayload, req: Request, body?: { override?: boolean }): Promise<GovernanceContext> {
    let override = Boolean(body?.override) || admin.role === 'super_admin';
    if (override && admin.role !== 'super_admin') {
      override = await this.rbac.adminHasPermissions(admin.sub, ['plm:override']);
    }
    return {
      adminUserId: admin.sub,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      override,
    };
  }

  @RequirePermissions('plm:read')
  @Get('dashboard')
  dashboard() {
    return this.plm.dashboard();
  }

  @RequirePermissions('plm:read')
  @Get('readiness-dashboard')
  readinessDashboard() {
    return this.plm.readinessDashboard();
  }

  @RequirePermissions('plm:read')
  @Get('approval-queue')
  approvalQueue(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.plm.approvalQueue(Number(page ?? 1), Number(limit ?? 20));
  }

  @RequirePermissions('plm:read')
  @Get('publishing-queue')
  publishingQueue() {
    return this.plm.publishingQueue();
  }

  @RequirePermissions('plm:read')
  @Get('activity')
  globalActivity(@Query('productId') productId?: string, @Query('limit') limit?: string) {
    if (!productId) return [];
    return this.plm.productActivity(productId, Number(limit ?? 50));
  }

  @RequirePermissions('plm:read')
  @Get('products/search')
  search(@Query() q: Record<string, unknown>) {
    const parsed = plmSearchQuerySchema.parse(q);
    return this.plm.search(parsed);
  }

  @RequirePermissions('plm:write')
  @Post('products')
  createDraftProduct(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.plm.createDraftProduct(body, admin.sub);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/ensure-skeleton')
  ensureSkeleton(@Param('id') id: string) {
    return this.plm.ensureProductSkeleton(id);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/step/:step')
  getDraft(@Param('id') id: string, @Param('step') step: string) {
    plmStepSchema.parse(step);
    return this.plm.getDraft(id, step);
  }

  @RequirePermissions('plm:write')
  @Patch('products/:id/step/:step')
  upsertDraft(
    @Param('id') id: string,
    @Param('step') step: string,
    @Body() body: Record<string, unknown>,
    @CurrentUser() admin: JwtPayload,
  ) {
    plmStepSchema.parse(step);
    return this.plm.upsertDraft(id, step, body, admin.sub);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/validate/:step')
  validate(@Param('step') step: string, @Body() body: Record<string, unknown>) {
    plmStepSchema.parse(step);
    return this.plm.validateStep(step, body);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/submit-approval')
  async submit(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: Record<string, unknown>) {
    return this.plm.submitForApproval(id, await this.ctx(admin, req, body as { override?: boolean }));
  }

  @RequirePermissions('plm:approve')
  @Post('products/:id/approve')
  async approve(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { notes?: string; override?: boolean }) {
    return this.plm.approve(id, await this.ctx(admin, req, body), body.notes);
  }

  @RequirePermissions('plm:approve')
  @Post('products/:id/request-changes')
  async requestChanges(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { notes: string }) {
    return this.plm.requestChanges(id, await this.ctx(admin, req), body.notes);
  }

  @RequirePermissions('plm:approve')
  @Post('products/:id/reject')
  async reject(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { reason: string }) {
    return this.plm.reject(id, await this.ctx(admin, req), body.reason);
  }

  @RequirePermissions('plm:approve')
  @Post('products/bulk-approval')
  async bulkApproval(@CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { productIds: string[]; action: 'approve' | 'reject'; notes?: string }) {
    return this.plm.bulkApproval(body.productIds ?? [], body.action, await this.ctx(admin, req), body.notes);
  }

  @RequirePermissions('plm:publish')
  @Post('products/:id/publish')
  async publish(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { override?: boolean }) {
    return this.plm.publish(id, await this.ctx(admin, req, body));
  }

  @RequirePermissions('plm:publish')
  @Post('products/:id/publish-changes')
  async publishChanges(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { override?: boolean }) {
    return this.plm.publishChanges(id, await this.ctx(admin, req, body));
  }

  @RequirePermissions('plm:publish')
  @Post('products/:id/unpublish')
  async unpublish(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request) {
    return this.plm.unpublish(id, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:publish')
  @Post('products/:id/schedule-publish')
  async schedulePublish(
    @Param('id') id: string,
    @CurrentUser() admin: JwtPayload,
    @Req() req: Request,
    @Body() body: { publishAt: string; unpublishAt?: string; override?: boolean },
  ) {
    return this.plm.schedulePublish(id, body.publishAt, await this.ctx(admin, req, body), body.unpublishAt);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/preview-token')
  previewToken(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.plm.previewToken(id, admin.sub);
  }

  /** Lifecycle guidance for the signed-in admin: status, blockers, next action. */
  @RequirePermissions('plm:read')
  @Get('products/:id/lifecycle')
  lifecycle(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.plm.lifecycle(id, admin.sub, admin.role);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/quality')
  quality(@Param('id') id: string) {
    return this.plm.evaluateQuality(id);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/completeness')
  completeness(@Param('id') id: string) {
    return this.plm.completeness(id);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/archive')
  async archive(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request) {
    return this.plm.archive(id, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/restore')
  async restore(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request) {
    return this.plm.restore(id, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:write')
  @Delete('products/:id')
  async softDelete(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request) {
    return this.plm.softDelete(id, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/versions')
  versions(@Param('id') id: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.plm.listVersions(id, Number(page ?? 1), Number(limit ?? 20));
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/versions/compare')
  compareVersions(@Param('id') id: string, @Query('from') from: string, @Query('to') to: string) {
    return this.plm.compareVersions(id, from, to);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/versions/:versionId')
  getVersion(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.plm.getVersion(id, versionId);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/versions/:versionId/restore')
  async restoreVersion(@Param('id') id: string, @Param('versionId') versionId: string, @CurrentUser() admin: JwtPayload, @Req() req: Request) {
    return this.plm.restoreVersion(id, versionId, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/activity')
  activity(@Param('id') id: string, @Query('limit') limit?: string) {
    return this.plm.productActivity(id, Number(limit ?? 50));
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/workflow-history')
  workflowHistory(@Param('id') id: string) {
    return this.plm.workflowHistory(id);
  }

  @RequirePermissions('plm:bulk')
  @Post('bulk')
  async startBulk(@CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { operation: string; productIds: string[]; params?: Record<string, unknown> }) {
    const op = bulkOperationTypes.find((t) => t === body.operation);
    if (!op) throw new BadRequestException('Invalid bulk operation');
    return this.plm.startBulk(op, body.productIds ?? [], body.params ?? {}, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:bulk')
  @Get('bulk/:id')
  getBulk(@Param('id') id: string) {
    return this.plm.getBulkOperation(id);
  }

  @RequirePermissions('plm:bulk')
  @Get('bulk/:id/report')
  bulkReport(@Param('id') id: string) {
    return this.plm.bulkReport(id);
  }

  @RequirePermissions('plm:read')
  @Get('notifications')
  notifications(@CurrentUser() admin: JwtPayload) {
    return this.plm.adminNotificationsList(admin.sub);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/classifications')
  classifications(@Param('id') id: string) {
    return this.plm.getClassifications(id);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/classifications')
  setClassifications(
    @Param('id') id: string,
    @Body() body: { items: Array<{ dimensionType: string; dimensionId: string }> },
  ) {
    return this.plm.setClassifications(id, body.items ?? []);
  }

  @RequirePermissions('attributes:read')
  @Get('categories/:categoryId/attribute-definitions')
  listAttrDefs(@Param('categoryId') categoryId: string) {
    return this.plm.listCategoryAttributeDefinitions(categoryId);
  }

  @RequirePermissions('attributes:write')
  @Post('categories/:categoryId/attribute-definitions')
  upsertAttrDef(@Param('categoryId') categoryId: string, @Body() body: Record<string, unknown>) {
    return this.plm.upsertCategoryAttributeDefinition({
      categoryId,
      attributeId: String(body.attributeId ?? ''),
      required: Boolean(body.required ?? false),
      unit: (body.unit as string | undefined) ?? null,
      dataType: (body.dataType as string | undefined) ?? 'text',
      validation: (body.validation as Record<string, unknown> | undefined) ?? {},
      filterable: Boolean(body.filterable ?? true),
      sortable: Boolean(body.sortable ?? false),
      searchWeight: Number(body.searchWeight ?? 0),
      sortOrder: Number(body.sortOrder ?? 0),
    });
  }

  @RequirePermissions('attributes:write')
  @Post('attribute-definitions/:id/delete')
  deleteAttrDef(@Param('id') id: string) {
    return this.plm.deleteCategoryAttributeDefinition(id);
  }

  @RequirePermissions('variants:read')
  @Get('products/:id/options')
  listOptions(@Param('id') id: string) {
    return this.plm.listProductOptions(id);
  }

  @RequirePermissions('variants:write')
  @Post('products/:id/options')
  upsertOption(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.plm.upsertProductOption(id, {
      code: String(body.code ?? ''),
      name: String(body.name ?? ''),
      sortOrder: Number(body.sortOrder ?? 0),
    });
  }

  @RequirePermissions('variants:read')
  @Get('options/:optionId/values')
  listOptionValues(@Param('optionId') optionId: string) {
    return this.plm.listOptionValues(optionId);
  }

  @RequirePermissions('variants:write')
  @Post('options/:optionId/values')
  upsertOptionValue(@Param('optionId') optionId: string, @Body() body: Record<string, unknown>) {
    return this.plm.upsertOptionValue(optionId, {
      value: String(body.value ?? ''),
      sortOrder: Number(body.sortOrder ?? 0),
    });
  }

  @RequirePermissions('variants:write')
  @Patch('option-values/:valueId')
  renameOptionValue(@Param('valueId') valueId: string, @Body() body: { value?: string }) {
    return this.plm.renameOptionValue(valueId, String(body.value ?? ''));
  }

  @RequirePermissions('variants:write')
  @Delete('option-values/:valueId')
  removeOptionValue(@Param('valueId') valueId: string) {
    return this.plm.removeOptionValue(valueId);
  }

  @RequirePermissions('variants:read')
  @Get('products/:id/variants')
  listVariantsLifecycle(@Param('id') id: string) {
    return this.plm.listVariantsLifecycle(id);
  }

  @RequirePermissions('variants:write')
  @Post('products/:id/variants/apply-config')
  applyVariantConfig(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.plm.applyVariantConfig(id, {
      renames: Array.isArray(body.renames) ? (body.renames as Array<{ valueId: string; newValue: string }>) : [],
      adds: Array.isArray(body.adds) ? (body.adds as Array<{ optionId: string; value: string; sortOrder?: number }>) : [],
      removes: Array.isArray(body.removes) ? (body.removes as Array<{ valueId: string }>) : [],
      createMissing: body.createMissing !== false,
    });
  }

  @RequirePermissions('variants:write')
  @Post('products/:id/variants/generate')
  generateVariants(@Param('id') id: string) {
    return this.plm.generateVariants(id);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/media/images')
  setImages(@Param('id') id: string, @Body() body: { images: Array<{ url: string; alt?: string | null; variantId?: string | null }> }) {
    return this.plm.setProductImages(id, body.images ?? []);
  }

  @RequirePermissions('plm:read', 'analytics:read')
  @Get('analytics/dashboard')
  analyticsDashboard(@Query() query: Record<string, unknown>) {
    return this.plm.analyticsDashboard(query);
  }

  @RequirePermissions('plm:read', 'analytics:read')
  @Get('analytics/leaderboards/:type')
  analyticsLeaderboard(@Param('type') type: string, @Query() query: Record<string, unknown>) {
    return this.plm.analyticsLeaderboard(type as never, query);
  }

  @RequirePermissions('plm:read', 'analytics:read')
  @Get('analytics/products/:id')
  productAnalytics(@Param('id') id: string, @Query() query: Record<string, unknown>) {
    return this.plm.productAnalytics(id, query);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/relationships')
  listRelationships(@Param('id') id: string, @Query('type') type?: string) {
    return this.plm.listRelationships(id, type);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/relationships')
  async createRelationship(@Param('id') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { relatedProductId: string; type: string; priority?: number; sortOrder?: number; notes?: string }) {
    return this.plm.createRelationship(id, body as never, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:write')
  @Patch('relationships/:relationId')
  async updateRelationship(@Param('relationId') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { priority?: number; sortOrder?: number; isActive?: boolean; notes?: string }) {
    return this.plm.updateRelationship(id, body, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:write')
  @Delete('relationships/:relationId')
  async deleteRelationship(@Param('relationId') id: string, @CurrentUser() admin: JwtPayload, @Req() req: Request) {
    return this.plm.deleteRelationship(id, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:read')
  @Get('relationship-rules')
  listRelationshipRules() {
    return this.plm.listRelationshipRules();
  }

  @RequirePermissions('plm:write')
  @Post('relationship-rules')
  upsertRelationshipRule(@Body() body: Record<string, unknown>) {
    return this.plm.upsertRelationshipRule(body as never);
  }

  @RequirePermissions('plm:write')
  @Delete('relationship-rules/:id')
  deleteRelationshipRule(@Param('id') id: string) {
    return this.plm.deleteRelationshipRule(id);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/relationships/regenerate')
  regenerateRelationships(@Param('id') id: string) {
    return this.plm.regenerateRelationships(id);
  }

  @RequirePermissions('plm:write')
  @Post('relationships/regenerate-all')
  regenerateAllRelationships() {
    return this.plm.regenerateAllRelationships();
  }

  @RequirePermissions('plm:bulk')
  @Post('import')
  async startImport(@CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { content: string; format?: 'csv' | 'xlsx' | 'json' }) {
    return this.plm.startImport(body.content, body.format ?? 'csv', await this.ctx(admin, req));
  }

  @RequirePermissions('plm:bulk')
  @Post('import/:jobId/map')
  mapImport(@Param('jobId') jobId: string, @Body() body: { mapping: Record<string, string> }) {
    return this.plm.mapImport(jobId, body.mapping ?? {});
  }

  @RequirePermissions('plm:bulk')
  @Post('import/:jobId/preview')
  previewImport(@Param('jobId') jobId: string) {
    return this.plm.previewImport(jobId);
  }

  @RequirePermissions('plm:bulk')
  @Post('import/:jobId/execute')
  async executeImport(@Param('jobId') jobId: string, @CurrentUser() admin: JwtPayload, @Req() req: Request) {
    return this.plm.executeImport(jobId, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:bulk')
  @Get('import-export/:jobId')
  getImportExportJob(@Param('jobId') jobId: string) {
    return this.plm.getImportExportJob(jobId);
  }

  @RequirePermissions('plm:bulk')
  @Get('import-export')
  listImportExportJobs(@CurrentUser() admin: JwtPayload) {
    return this.plm.listImportExportJobs(admin.sub);
  }

  @RequirePermissions('plm:bulk')
  @Post('export')
  async startExport(@CurrentUser() admin: JwtPayload, @Req() req: Request, @Body() body: { filters?: Record<string, unknown>; productIds?: string[] }) {
    return this.plm.startExport(body.filters ?? {}, body.productIds, await this.ctx(admin, req));
  }

  @RequirePermissions('plm:bulk')
  @Get('export/template')
  exportTemplate() {
    return { csv: this.plm.exportTemplate() };
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/validation')
  async validateProduct(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    const override = await this.rbac.adminHasPermissions(admin.sub, ['plm:override']);
    return this.plm.validateProduct(id, override);
  }

  @RequirePermissions('plm:read')
  @Get('validation/dashboard')
  validationDashboard() {
    return this.plm.validationDashboard();
  }
}
