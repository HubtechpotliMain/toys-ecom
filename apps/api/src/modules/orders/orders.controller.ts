import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { OrdersService } from './orders.service';
import { IsObject, IsOptional, IsString, IsUUID } from 'class-validator';

class CheckoutValidateDto { @IsObject() shippingAddress!: Record<string, unknown>; @IsOptional() @IsString() couponCode?: string; }
class CreateOrderDto extends CheckoutValidateDto {
  @IsOptional() @IsObject() billingAddress?: Record<string, unknown>;
  @IsUUID() idempotencyKey!: string; @IsOptional() @IsString() notes?: string;
}

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('checkout/validate') validate(@CurrentUser() user: JwtPayload, @GuestId() guestId: string | undefined, @Body() dto: CheckoutValidateDto) {
    return this.orders.validateCheckout(user?.sub, guestId, dto);
  }
  @Post() create(@CurrentUser() user: JwtPayload, @Body() dto: CreateOrderDto) { return this.orders.createOrder(user.sub, dto); }
  @Get() list(@CurrentUser() user: JwtPayload, @Query('page') page?: number) { return this.orders.listOrders(user.sub, page); }
  @Get(':id') detail(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.orders.getOrderDetail(id, user.sub); }
}

@ApiTags('orders-admin')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/orders')
export class OrdersAdminController {
  constructor(private readonly orders: OrdersService) {}
  @RequirePermissions('orders:read') @Get() list(@Query('page') page?: number) { return this.orders.listAllOrders(page); }
  @RequirePermissions('orders:read') @Get(':id') detail(@Param('id') id: string) { return this.orders.getOrderDetail(id); }
}
