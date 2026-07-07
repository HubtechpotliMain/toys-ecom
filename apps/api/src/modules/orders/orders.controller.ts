import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { createReadStream, existsSync } from 'fs';
import { join } from 'path';
import { AdminOnly, Public, OptionalAuth, RequirePermissions } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { OrdersService } from './orders.service';
import { InvoiceService } from '../invoices/invoice.service';
import { IsObject, IsOptional, IsString, IsUUID } from 'class-validator';

class CheckoutValidateDto { @IsObject() shippingAddress!: Record<string, unknown>; @IsOptional() @IsString() couponCode?: string; }
class CreateOrderDto extends CheckoutValidateDto {
  @IsOptional() @IsObject() billingAddress?: Record<string, unknown>;
  @IsUUID() idempotencyKey!: string; @IsOptional() @IsString() notes?: string;
}
class CancelOrderDto { @IsOptional() @IsString() reason?: string; }

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly invoices: InvoiceService,
  ) {}

  @Post('checkout/validate') validate(@CurrentUser() user: JwtPayload, @GuestId() guestId: string | undefined, @Body() dto: CheckoutValidateDto) {
    return this.orders.validateCheckout(user?.sub, guestId, dto);
  }
  @Post() create(@CurrentUser() user: JwtPayload, @Body() dto: CreateOrderDto) { return this.orders.createOrder(user.sub, dto); }

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('sort') sort?: 'newest' | 'oldest',
  ) {
    return this.orders.listOrders(user.sub, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      status,
      search,
      sort: sort ?? 'newest',
    });
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Body() dto: CancelOrderDto) {
    return this.orders.cancelOrder(id, user.sub, dto);
  }

  @Post(':id/reorder')
  reorder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.orders.reorder(id, user.sub);
  }

  @Get(':id/invoice')
  async invoice(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Res() res: Response) {
    await this.orders.getOrderDetail(id, user.sub);
    const inv = await this.invoices.getForOrder(id);
    if (!inv?.pdfUrl) throw new Error('Invoice not found');
    const filePath = join(process.cwd(), inv.pdfUrl.replace(/^\//, ''));
    if (!existsSync(filePath)) throw new Error('Invoice file not found');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${inv.invoiceNumber}.pdf"`);
    createReadStream(filePath).pipe(res);
  }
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
