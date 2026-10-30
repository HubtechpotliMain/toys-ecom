import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AdminOnly, RequirePermissions } from '../../../common/decorators';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';
import { CourierBookingService } from './courier-booking.service';
import { CourierDocumentService } from './courier-document.service';
import { CourierPackageService } from './courier-package.service';
import { CourierProviderRegistry } from './courier-provider.registry';
import { CourierRateService } from './courier-rate.service';
import { CourierReportingService } from './courier-reporting.service';
import { CourierSettingsService } from './courier-settings.service';
import { CourierTrackingService } from './courier-tracking.service';
import { PACKAGE_TYPES } from './package-engine';
import type { RateSort } from './rate-comparison';
import type { PackageDraft } from './package-engine';

class PackageDraftDto implements PackageDraft {
  @IsDefined() weight!: number | string;
  @IsIn(['g', 'kg']) weightUnit!: 'g' | 'kg';
  @IsDefined() length!: number | string;
  @IsDefined() width!: number | string;
  @IsDefined() height!: number | string;
  @IsIn(['cm', 'in']) dimensionUnit!: 'cm' | 'in';
  @IsOptional() @IsIn([...PACKAGE_TYPES]) packageType?: (typeof PACKAGE_TYPES)[number];
  @IsOptional() @IsString() @MaxLength(80) material?: string | null;
  @IsOptional() declaredValue?: number | string | null;
  @IsOptional() @IsString() @MaxLength(200) contents?: string | null;
  @IsOptional() @IsBoolean() fragile?: boolean;
  @IsOptional() @IsString() @MaxLength(300) instructions?: string | null;
}

class SavePackagesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => PackageDraftDto)
  packages!: PackageDraftDto[];
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) acknowledgedWarnings?: string[];
}

class RatesDto {
  @IsOptional() @IsIn(['cheapest', 'fastest', 'provider', 'delivery']) sort?: RateSort;
}

class BookDto {
  @IsString() @Matches(/^[0-9a-f-]{36}$/i) quoteId!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1_000_000) expectedTotal!: number;
  @IsOptional() @IsIn(['A4', 'THERMAL_4X6', 'ANY']) labelPreference?: 'A4' | 'THERMAL_4X6' | 'ANY';
}

class ReasonDto {
  @IsString() @MaxLength(300) reason!: string;
}

class ResolveDto {
  @IsIn(['RELEASE', 'ATTACH']) action!: 'RELEASE' | 'ATTACH';
  @IsString() @MaxLength(300) reason!: string;
  @IsOptional() @IsString() @MaxLength(200) providerShipmentId?: string;
  @IsOptional() @IsString() @MaxLength(100) trackingId?: string;
}

class EnableDto {
  @IsBoolean() enabled!: boolean;
}

class PolicyDto {
  @IsOptional() @IsInt() volumetricDivisor?: number | null;
  @IsOptional() @IsInt() weightSlabGrams?: number | null;
  @IsOptional() @IsIn(['CEIL_TO_SLAB', 'NEAREST_SLAB', 'NONE']) weightRounding?: string | null;
}

class ProbeDto {
  @Matches(/^\d{6}$/) pincode!: string;
  @IsString() @MaxLength(60) city!: string;
  @IsString() @MaxLength(60) state!: string;
}

class TemplateDto {
  @IsString() @MaxLength(80) name!: string;
  @IsOptional() @IsIn([...PACKAGE_TYPES]) packageType?: string;
  @IsOptional() @IsString() @MaxLength(80) material?: string;
  @IsNumber() @Min(0.1) @Max(300) lengthCm!: number;
  @IsNumber() @Min(0.1) @Max(300) widthCm!: number;
  @IsNumber() @Min(0.1) @Max(300) heightCm!: number;
  @IsOptional() @IsInt() @Min(0) @Max(20_000) tareGrams?: number;
}

class InvoiceDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1_000_000) invoicedTotal!: number;
  @IsOptional() @IsInt() @Min(1) billedWeightGrams?: number;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class BulkLabelsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @IsString({ each: true }) shipmentIds!: string[];
}

/**
 * Multi-courier shipping admin API. Everything here runs server-side: the
 * browser never sees a courier credential, a raw courier URL or a request token.
 * All routes need `shipping:write`, the permission the existing shipping
 * endpoints already use.
 */
@ApiTags('courier')
@ApiBearerAuth()
@AdminOnly()
@RequirePermissions('shipping:write')
@Controller('admin/courier')
export class CourierController {
  constructor(
    private readonly registry: CourierProviderRegistry,
    private readonly settings: CourierSettingsService,
    private readonly packages: CourierPackageService,
    private readonly rates: CourierRateService,
    private readonly booking: CourierBookingService,
    private readonly documents: CourierDocumentService,
    private readonly tracking: CourierTrackingService,
    private readonly reporting: CourierReportingService,
  ) {}

  // ─── Providers ──────────────────────────────────────────────────────────────
  @Get('providers')
  providers() {
    return this.registry.statuses();
  }

  @Post('providers/:key/test')
  async test(@Param('key') key: string, @Body() body: ProbeDto) {
    const provider = this.registry.get(key);
    if (!provider.testConnection) return { ok: false, verified: false, message: 'This provider has no connection test.' };
    const probe = body?.pincode ? await this.rates.buildProbeInput(body) : undefined;
    const result = await provider.testConnection(probe);
    return { ...result, provider: await provider.describe() };
  }

  @Patch('providers/:key/enabled')
  setEnabled(@Param('key') key: string, @Body() body: EnableDto, @CurrentUser() user: JwtPayload) {
    return this.registry.setEnabled(key, body.enabled, user.sub);
  }

  @Patch('providers/:key/policy')
  async setPolicy(@Param('key') key: string, @Body() body: PolicyDto, @CurrentUser() user: JwtPayload) {
    this.registry.get(key);
    await this.settings.updatePolicy(key, body, user.sub);
    return this.registry.get(key).describe();
  }

  // ─── Package ────────────────────────────────────────────────────────────────
  @Get('orders/:orderId/package')
  getPackage(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.packages.getForOrder(orderId);
  }

  @Put('orders/:orderId/package')
  savePackage(@Param('orderId', ParseUUIDPipe) orderId: string, @Body() body: SavePackagesDto, @CurrentUser() user: JwtPayload) {
    return this.packages.save(orderId, body, user.sub);
  }

  @Get('package-templates')
  templates(@Query('all') all?: string) {
    return this.packages.listTemplates(all === 'true');
  }

  @Post('package-templates')
  createTemplate(@Body() body: TemplateDto, @CurrentUser() user: JwtPayload) {
    return this.packages.createTemplate(body, user.sub);
  }

  @Patch('package-templates/:id/active')
  setTemplateActive(@Param('id', ParseUUIDPipe) id: string, @Body() body: EnableDto) {
    return this.packages.setTemplateActive(id, body.enabled);
  }

  // ─── Rates / booking ────────────────────────────────────────────────────────
  @Post('orders/:orderId/rates')
  compare(@Param('orderId', ParseUUIDPipe) orderId: string, @Body() body: RatesDto, @CurrentUser() user: JwtPayload) {
    return this.rates.compare(orderId, body.sort ?? 'cheapest', user.sub);
  }

  @Post('orders/:orderId/book')
  book(@Param('orderId', ParseUUIDPipe) orderId: string, @Body() body: BookDto, @CurrentUser() user: JwtPayload) {
    return this.booking.book(orderId, body, user.sub);
  }

  @Get('orders/:orderId/shipping')
  orderShipping(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.booking.getOrderShipping(orderId);
  }

  // ─── Shipments ──────────────────────────────────────────────────────────────
  @Get('shipments')
  list(
    @Query('provider') provider?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.reporting.list({ provider, status, from, to, limit: limit ? Number(limit) : undefined, offset: offset ? Number(offset) : undefined });
  }

  @Get('shipments/uncertain')
  uncertain() {
    return this.reporting.uncertain();
  }

  @Post('shipments/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() body: ReasonDto, @CurrentUser() user: JwtPayload) {
    return this.booking.cancel(id, body.reason, user.sub);
  }

  @Post('shipments/:id/resolve')
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() body: ResolveDto, @CurrentUser() user: JwtPayload) {
    return this.booking.resolveUncertain(id, body, user.sub);
  }

  @Post('shipments/:id/sync')
  sync(@Param('id', ParseUUIDPipe) id: string) {
    return this.tracking.syncShipment(id);
  }

  @Post('tracking/sync-all')
  syncAll() {
    return this.tracking.runBatch();
  }

  @Patch('shipments/:id/invoice')
  invoice(@Param('id', ParseUUIDPipe) id: string, @Body() body: InvoiceDto, @CurrentUser() user: JwtPayload) {
    return this.reporting.recordInvoice(id, body, user.sub);
  }

  /**
   * Streams the courier's original label (never regenerated or altered). Reprint
   * any number of times — this never creates a booking. Raw bytes, so it is not
   * routed through the JSON envelope; the admin fetches it as a blob.
   */
  @Get('shipments/:id/label')
  async label(@Param('id', ParseUUIDPipe) id: string, @Query('format') format: string | undefined, @Res() res: Response) {
    const fmt = format && ['PDF', 'PNG', 'ZPL'].includes(format.toUpperCase()) ? (format.toUpperCase() as 'PDF' | 'PNG' | 'ZPL') : undefined;
    const label = await this.documents.getLabel(id, fmt);
    res.setHeader('Content-Type', label.mime);
    res.setHeader('Content-Disposition', `inline; filename="${label.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Label-Source', label.source);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(label.bytes);
  }

  /**
   * One PDF containing every selected courier label, for a single print job.
   * Skipped labels (ZPL, unreadable, missing) are listed in `X-Skipped` so the
   * admin is told exactly what did not make it onto the sheet.
   */
  @Post('labels/bulk')
  async bulkLabels(@Body() body: BulkLabelsDto, @Res() res: Response) {
    const merged = await this.documents.mergeLabels(body.shipmentIds);
    if (!merged.pdf) {
      res.status(422).json({ success: false, data: null, error: { code: 'NO_PRINTABLE_LABELS', message: 'None of the selected shipments has a printable PDF/PNG label.', meta: { skipped: merged.skipped } } });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="labels.pdf"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Included-Count', String(merged.included.length));
    res.setHeader('X-Skipped', encodeURIComponent(JSON.stringify(merged.skipped)));
    res.send(merged.pdf);
  }

  // ─── Reports ────────────────────────────────────────────────────────────────
  @Get('analytics')
  analytics(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reporting.analytics(from, to);
  }

  @Get('reconciliation')
  reconciliation(@Query('limit') limit?: string) {
    return this.reporting.reconciliation(limit ? Number(limit) : 100);
  }
}
