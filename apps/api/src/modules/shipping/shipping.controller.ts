import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ShippingService } from './shipping.service';
import { ShiprocketPickupLocationService } from './pickup-location.service';
import { PackingService } from '../fulfillment/packing/packing.service';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import { validateMeasuredPackage } from './shipment-package';
import { resolveEta } from './delivery-eta';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class RatesQueryDto {
  @IsString() pickupPincode!: string;
  @IsString() deliveryPincode!: string;
  @IsNumber() weight!: number;
}

class AssignAwbDto {
  @IsNumber() courierId!: number;
}

class AllocateDto {
  @IsOptional() @IsUUID() warehouseId?: string;
}

class PackItemDto {
  @IsUUID() orderItemId!: string;
  @IsNumber() quantityPacked!: number;
  @IsOptional() @IsBoolean() checked?: boolean;
}

class CompletePackDto {
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => PackItemDto)
  items?: PackItemDto[];
  @IsOptional() @IsNumber() packageWeightKg?: number;
  @IsOptional() @IsNumber() lengthCm?: number;
  @IsOptional() @IsNumber() breadthCm?: number;
  @IsOptional() @IsNumber() heightCm?: number;
  @IsOptional() @IsBoolean() qualityChecked?: boolean;
  @IsOptional() @IsString() notes?: string;
}

/**
 * The physically measured parcel. Units are explicit in the field names so a
 * gram can never be posted into a kilogram column; the service validates
 * ranges and rejects zero/negative/absurd values.
 */
class BulkShipmentsDto {
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  orderIds!: string[];
}

class MeasuredPackageDto {
  @IsNumber() weightGrams!: number;
  @IsNumber() lengthCm!: number;
  @IsNumber() widthCm!: number;
  @IsNumber() heightCm!: number;
  /** Required by the service when this corrects an already-recorded package. */
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

@ApiTags('shipping')
@Controller('shipping')
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  /**
   * Raw Shiprocket serviceability, including per-courier freight and COD
   * charges — our INTERNAL logistics cost, not the shipping fee the customer
   * is quoted. It was @Public(), so anyone could read our courier rate card
   * and, because it proxies straight through, burn the merchant Shiprocket
   * quota for free. No app calls it: the storefront uses /shipping/estimate,
   * which returns only serviceability and ETA.
   */
  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('shipping:write')
  @Get('rates')
  rates(@Query() q: RatesQueryDto) {
    return this.shipping.getRates(q.pickupPincode, q.deliveryPincode, q.weight);
  }

  /**
   * Public serviceability + delivery estimate.
   *
   * The raw provider fields are normalized and validated here rather than
   * returned as-is: Shiprocket sends `estimated_delivery_days` as a string and
   * can return a stale or unparseable `etd`, and a storefront that trusts those
   * verbatim will print a wrong date. A candidate that fails validation yields
   * `deliveryDate: null`, and the caller shows an honest empty state instead.
   */
  @Public()
  @Get('estimate')
  async estimate(@Query('pincode') pincode: string, @Query('weight') weight?: string) {
    const raw = await this.shipping.estimateDelivery(pincode, weight ? Number(weight) : 500);
    const { eta } = resolveEta({ etd: raw.etd, estimatedDays: raw.estimatedDays });
    return {
      pincode: raw.pincode,
      serviceable: raw.serviceable,
      estimatedDays: eta?.days ?? null,
      deliveryDate: eta?.date ?? null,
      source: eta?.source ?? null,
      weightGrams: raw.weightGrams,
    };
  }

  /**
   * Returns Shiprocket's raw tracking payload, which carries consignee
   * details. Keyed only on an AWB — a guessable, sequential courier number —
   * it was an unauthenticated lookup of another customer's delivery data.
   * Customers track through POST /orders/track, which requires the order
   * number AND a matching contact detail (see OrdersService.trackGuestOrder).
   */
  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('shipping:write')
  @Get('track/:awb')
  track(@Param('awb') awb: string) {
    return this.shipping.track(awb);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('shipping:write')
  @Post('admin/shipments/:orderId')
  create(@Param('orderId') orderId: string, @CurrentUser() user: JwtPayload) {
    return this.shipping.createShipment(orderId, user.sub);
  }

  /** @deprecated Prefer /admin/shipping/shipments/:orderId/awb */
  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('shipping:write')
  @Post('admin/awb/:shipmentId')
  assignAwbLegacy(@Param('shipmentId') id: string, @Body() body: AssignAwbDto, @CurrentUser() user: JwtPayload) {
    return this.shipping.assignAwb(id, body.courierId, user.sub);
  }
}

@ApiTags('fulfillment-admin')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin')
export class FulfillmentAdminController {
  constructor(
    private readonly shipping: ShippingService,
    private readonly packing: PackingService,
    private readonly allocation: WarehouseAllocationService,
    private readonly pickupLocations: ShiprocketPickupLocationService,
  ) {}

  /**
   * Shiprocket integration health for the admin settings page.
   *
   * Reports credentials-present, authentication, the account's pickup
   * addresses, and whether a pickup location can be selected — each as a
   * separate fact, because that is what tells an admin which one to fix.
   * Returns no credentials and no auth token.
   */
  @RequirePermissions('shipping:write')
  @Get('shipping/integration-health')
  integrationHealth(@Query('warehouseId') warehouseId?: string) {
    return this.pickupLocations.health(warehouseId ?? null);
  }

  /** The account's pickup addresses, for the admin to read the exact nickname off. */
  @RequirePermissions('shipping:write')
  @Get('shipping/pickup-locations')
  listPickupLocations(@Query('refresh') refresh?: string) {
    return this.pickupLocations.listPickupLocations(refresh === 'true');
  }

  @RequirePermissions('orders:ship')
  @Get('fulfillment/packing-queue')
  packingQueue(@Query('limit') limit?: string) {
    return this.packing.getPackingQueue(limit ? Number(limit) : 50);
  }

  @RequirePermissions('orders:ship')
  @Post('fulfillment/orders/:id/allocate')
  allocate(@Param('id') id: string, @Body() dto: AllocateDto) {
    return this.allocation.allocateForOrder(id, dto.warehouseId);
  }

  @RequirePermissions('orders:ship')
  @Post('fulfillment/orders/:id/pack/start')
  startPack(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.packing.startPacking(id, user.sub);
  }

  @RequirePermissions('orders:ship')
  @Post('fulfillment/orders/:id/pack/complete')
  completePack(@Param('id') id: string, @Body() dto: CompletePackDto, @CurrentUser() user: JwtPayload) {
    return this.packing.completePacking(id, dto, user.sub);
  }

  @RequirePermissions('orders:ship')
  @Get('fulfillment/orders/:id/packing-slip')
  packingSlip(@Param('id') id: string) {
    return this.packing.getPackingSlip(id);
  }

  @RequirePermissions('orders:ship')
  @Get('fulfillment/orders/:id/packing')
  packingJob(@Param('id') id: string) {
    return this.packing.getPackingJob(id);
  }

  /**
   * Records the measured parcel without touching packing-job state, so an
   * already-packed order whose catalog data is incomplete can be rescued from
   * the fulfillment page instead of by hand in the database.
   */
  @RequirePermissions('orders:ship')
  @Post('fulfillment/orders/:id/package')
  async recordPackage(
    @Param('id') id: string,
    @Body() dto: MeasuredPackageDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const measured = validateMeasuredPackage(dto);
    await this.packing.recordMeasuredPackage(id, measured, user.sub, dto.reason);
    return this.shipping.getShipmentReadiness(id);
  }

  /** Drives the admin shipping-readiness panel and its package-entry form. */
  @RequirePermissions('shipping:write')
  @Get('shipping/shipments/:orderId/readiness')
  readiness(@Param('orderId') orderId: string) {
    return this.shipping.getShipmentReadiness(orderId);
  }

  @RequirePermissions('shipping:write')
  @Get('shipping/shipments/:orderId')
  getShipment(@Param('orderId') orderId: string) {
    return this.shipping.getShipment(orderId);
  }

  @RequirePermissions('shipping:write')
  @Post('shipping/shipments/:orderId')
  createShipment(@Param('orderId') orderId: string, @CurrentUser() user: JwtPayload) {
    return this.shipping.createShipment(orderId, user.sub);
  }

  /**
   * Creates shipments one order at a time and reports each outcome. Every
   * order goes through createShipment's own checks (status, verified payment
   * or COD confirmation, package data, duplicate claim), so one bad order
   * fails alone and never blocks or poisons the rest.
   */
  @RequirePermissions('shipping:write')
  @Post('shipping/shipments-bulk')
  async createShipmentsBulk(@Body() dto: BulkShipmentsDto, @CurrentUser() user: JwtPayload) {
    const ids = [...new Set(dto.orderIds)];
    const results: Array<{ id: string; ok: boolean; error?: string; reused?: boolean }> = [];
    for (const id of ids) {
      try {
        const res = await this.shipping.createShipment(id, user.sub);
        results.push({ id, ok: true, reused: Boolean((res as { reused?: boolean }).reused) });
      } catch (err) {
        results.push({ id, ok: false, error: err instanceof Error ? err.message : 'Failed' });
      }
    }
    return {
      total: ids.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }

  @RequirePermissions('shipping:write')
  @Get('shipping/shipments/:orderId/couriers')
  couriers(@Param('orderId') orderId: string) {
    return this.shipping.getAvailableCouriers(orderId);
  }

  @RequirePermissions('shipping:write')
  @Post('shipping/shipments/:orderId/awb')
  assignAwb(
    @Param('orderId') orderId: string,
    @Body() body: AssignAwbDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.shipping.assignAwb(orderId, body.courierId, user.sub);
  }

  @RequirePermissions('shipping:write')
  @Post('shipping/shipments/:orderId/pickup')
  schedulePickup(@Param('orderId') orderId: string, @CurrentUser() user: JwtPayload) {
    return this.shipping.schedulePickup(orderId, user.sub);
  }

  @RequirePermissions('shipping:write')
  @Post('shipping/shipments/:orderId/label')
  label(@Param('orderId') orderId: string, @CurrentUser() user: JwtPayload) {
    return this.shipping.generateLabel(orderId, user.sub);
  }

  @RequirePermissions('shipping:write')
  @Post('shipping/shipments/:orderId/manifest')
  manifest(@Param('orderId') orderId: string, @CurrentUser() user: JwtPayload) {
    return this.shipping.generateManifest(orderId, user.sub);
  }

  @RequirePermissions('shipping:write')
  @Post('shipping/shipments/:orderId/invoice')
  invoice(@Param('orderId') orderId: string, @CurrentUser() user: JwtPayload) {
    return this.shipping.generateInvoice(orderId, user.sub);
  }

  @RequirePermissions('shipping:write')
  @Get('shipping/shipments/:orderId/tracking')
  tracking(@Param('orderId') orderId: string) {
    return this.shipping.getShipment(orderId);
  }

  @RequirePermissions('shipping:write')
  @Post('shipping/shipments/:orderId/mark-shipped')
  markShipped(@Param('orderId') orderId: string, @CurrentUser() user: JwtPayload) {
    return this.shipping.markShipped(orderId, user.sub);
  }
}
