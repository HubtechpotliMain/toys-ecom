import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ShippingService } from './shipping.service';
import { PackingService } from '../fulfillment/packing/packing.service';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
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

  @Public()
  @Get('estimate')
  estimate(@Query('pincode') pincode: string, @Query('weight') weight?: string) {
    return this.shipping.estimateDelivery(pincode, weight ? Number(weight) : 500);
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
  ) {}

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
