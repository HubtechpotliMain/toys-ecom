import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { createReadStream, existsSync } from 'fs';
import { join } from 'path';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { OrdersService } from './orders.service';
import { InvoiceService } from '../invoices/invoice.service';
import { IsInt, IsObject, IsOptional, IsString, IsUUID, ArrayMaxSize, ArrayMinSize } from 'class-validator';
import { Transform } from 'class-transformer';

class TrackOrderDto {
  @IsString() orderNumber!: string;
  @IsString() contact!: string;
}

class CheckoutValidateDto { @IsObject() shippingAddress!: Record<string, unknown>; @IsOptional() @IsString() couponCode?: string; }
class CreateOrderDto extends CheckoutValidateDto {
  @IsOptional() @IsObject() billingAddress?: Record<string, unknown>;
  @IsUUID() idempotencyKey!: string; @IsOptional() @IsString() notes?: string;
}
class CancelOrderDto { @IsOptional() @IsString() reason?: string; }
class UpdateStatusDto {
  @IsString() status!: string;
  @IsOptional() @IsString() notes?: string;
}

class AdminOrderListQuery {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() paymentStatus?: string;
  @IsOptional() @IsString() paymentMethod?: string;
  @IsOptional() @IsString() fulfillmentStatus?: string;
  @IsOptional() @IsString() warehouseId?: string;
  @IsOptional() @IsString() channel?: string;
  @IsOptional() @IsString() fromDate?: string;
  @IsOptional() @IsString() toDate?: string;
  @IsOptional() @IsString() sort?: 'newest' | 'oldest' | 'total_asc' | 'total_desc';
  @IsOptional() @Transform(({ value }) => parseInt(value, 10)) @IsInt() page?: number;
  @IsOptional() @Transform(({ value }) => parseInt(value, 10)) @IsInt() limit?: number;
}

class BulkStatusDto {
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  orderIds!: string[];
  @IsString() status!: string;
  @IsOptional() @IsString() notes?: string;
}

class BulkCancelDto {
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  orderIds!: string[];
  @IsOptional() @IsString() reason?: string;
}

class ExportOrdersDto {
  @IsOptional()
  @ArrayMaxSize(2000)
  @IsUUID('4', { each: true })
  orderIds?: string[];
  @IsOptional() @IsObject() filters?: Record<string, string | undefined>;
}

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly invoices: InvoiceService,
  ) {}

  // Public guest order-tracking lookup — see OrdersService.trackGuestOrder
  // for why it requires a matching contact detail, not just the order
  // number. Throttled well below the other @Public auth endpoints (OTP send
  // is 10/min) since this is a direct data-lookup, not a message-send.
  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('track')
  track(@Body() dto: TrackOrderDto) {
    return this.orders.trackGuestOrder(dto.orderNumber, dto.contact);
  }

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
  constructor(
    private readonly orders: OrdersService,
    private readonly invoices: InvoiceService,
  ) {}

  @RequirePermissions('orders:read')
  @Get('dashboard/summary')
  dashboardSummary() {
    return this.orders.getDashboardSummary();
  }

  @RequirePermissions('orders:read')
  @Get('analytics/kpis')
  omsKpis(@Query('range') range?: string) {
    return this.orders.getOmsKpis(range);
  }

  @RequirePermissions('orders:read')
  @Get('analytics/sla')
  omsSla() {
    return this.orders.getOmsSla();
  }

  @RequirePermissions('orders:read')
  @Get('analytics/reports')
  omsReports(@Query('range') range?: string) {
    return this.orders.getOmsReports(range);
  }

  @RequirePermissions('orders:read')
  @Get()
  list(@Query() query: AdminOrderListQuery) {
    return this.orders.listAllOrders({
      search: query.q,
      status: query.status,
      paymentStatus: query.paymentStatus,
      paymentMethod: query.paymentMethod,
      fulfillmentStatus: query.fulfillmentStatus,
      warehouseId: query.warehouseId,
      channel: query.channel,
      fromDate: query.fromDate,
      toDate: query.toDate,
      sort: query.sort,
      page: query.page,
      limit: query.limit,
    });
  }

  @RequirePermissions('orders:update')
  @Post('bulk/status')
  bulkStatus(@Body() dto: BulkStatusDto, @CurrentUser() user: JwtPayload) {
    return this.orders.bulkTransition(dto.orderIds, dto.status, user.sub, dto.notes);
  }

  @RequirePermissions('orders:cancel')
  @Post('bulk/cancel')
  bulkCancel(@Body() dto: BulkCancelDto, @CurrentUser() user: JwtPayload) {
    return this.orders.bulkCancel(dto.orderIds, user.sub, dto.reason);
  }

  @RequirePermissions('orders:read')
  @Post('export')
  exportCsv(@Body() dto: ExportOrdersDto) {
    const f = dto.filters ?? {};
    return this.orders.exportOrdersCsv({
      orderIds: dto.orderIds,
      query: {
        search: f.q,
        status: f.status,
        paymentStatus: f.paymentStatus,
        paymentMethod: f.paymentMethod,
        fulfillmentStatus: f.fulfillmentStatus,
        warehouseId: f.warehouseId,
        channel: f.channel,
        fromDate: f.fromDate,
        toDate: f.toDate,
      },
    });
  }

  @RequirePermissions('orders:read')
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.orders.getOrderDetail(id);
  }

  @RequirePermissions('orders:read')
  @Get(':id/invoice')
  async invoice(@Param('id') id: string, @Res() res: Response) {
    // Admin path — no userId ownership check, unlike the customer-facing
    // GET /orders/:id/invoice above which scopes to the requesting customer.
    await this.orders.getOrderDetail(id);
    const inv = await this.invoices.getForOrder(id);
    if (!inv?.pdfUrl) throw new Error('Invoice not found');
    const filePath = join(process.cwd(), inv.pdfUrl.replace(/^\//, ''));
    if (!existsSync(filePath)) throw new Error('Invoice file not found');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${inv.invoiceNumber}.pdf"`);
    createReadStream(filePath).pipe(res);
  }

  @RequirePermissions('orders:update')
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orders.adminTransition(id, dto.status, user.sub, dto.notes);
  }

  @RequirePermissions('orders:cancel')
  @Post(':id/cancel')
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orders.adminCancel(id, user.sub, dto.reason);
  }
}
