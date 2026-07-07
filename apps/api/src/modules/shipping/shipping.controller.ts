import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { ShippingService } from './shipping.service';
import { IsNumber, IsString } from 'class-validator';

class RatesQueryDto { @IsString() pickupPincode!: string; @IsString() deliveryPincode!: string; @IsNumber() weight!: number; }

@ApiTags('shipping')
@Controller('shipping')
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Public() @Get('rates') rates(@Query() q: RatesQueryDto) { return this.shipping.getRates(q.pickupPincode, q.deliveryPincode, q.weight); }

  @Public() @Get('estimate')
  estimate(@Query('pincode') pincode: string, @Query('weight') weight?: string) {
    const weightGrams = weight ? Number(weight) : 500;
    return this.shipping.estimateDelivery(pincode, weightGrams);
  }
  @Public() @Get('track/:awb') track(@Param('awb') awb: string) { return this.shipping.track(awb); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('shipping:write')
  @Post('admin/shipments/:orderId') create(@Param('orderId') orderId: string) { return this.shipping.createShipment(orderId); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('shipping:write')
  @Post('admin/awb/:shipmentId') assignAwb(@Param('shipmentId') id: string, @Body() body: { courierId: number }) {
    return this.shipping.assignAwb(id, body.courierId);
  }
}
