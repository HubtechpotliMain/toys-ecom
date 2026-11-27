import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { join } from 'path';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { OrdersService } from './orders.service';
import { OrdersAdminService } from './orders-admin.service';
import type { AdminOrderQuery, AdminOrderSort } from './orders-admin.repository';
import { ORDER_VIEWS, QUEUE_STAGES, isOrderView, isQueueStage, type OrderView, type QueueStage } from './fulfillment/order-views.sql';
import { InvoiceService } from '../invoices/invoice.service';
import { IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, ArrayMaxSize, ArrayMinSize, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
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

const ADMIN_SORTS: AdminOrderSort[] = [
  'newest', 'oldest', 'total_asc', 'total_desc', 'number_asc', 'number_desc', 'status_asc', 'status_desc',
];

class AdminOrderListQuery {
  @IsOptional() @IsIn([...ORDER_VIEWS]) view?: OrderView;
  @IsOptional() @IsIn(Object.keys(QUEUE_STAGES)) stage?: QueueStage;
  @IsOptional() @IsString() shipmentStatus?: string;
  @IsOptional() @IsString() @MaxLength(40) partner?: string;
  @IsOptional() @IsString() @MaxLength(30) courierStatus?: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() paymentStatus?: string;
  @IsOptional() @IsString() paymentMethod?: string;
  @IsOptional() @IsString() fulfillmentStatus?: string;
  @IsOptional() @IsString() warehouseId?: string;
  @IsOptional() @IsString() channel?: string;
  @IsOptional() @IsString() fromDate?: string;
  @IsOptional() @IsString() toDate?: string;
  @IsOptional() @IsIn(ADMIN_SORTS) sort?: AdminOrderSort;
  @IsOptional() @Transform(({ value }) => parseInt(value, 10)) @IsInt() @Min(1) page?: number;
  @IsOptional() @Transform(({ value }) => parseInt(value, 10)) @IsInt() @Min(1) @Max(100) limit?: number;
}

class RecordCodCollectionDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10_000_000) amount!: number;
  /** UTR / Shiprocket remittance id — every recorded rupee must trace to a record. */
  @IsString() @MinLength(3) @MaxLength(100) @Matches(/^[\w\-/.# ]+$/, { message: 'reference may contain letters, digits, spaces and - / . #' })
  reference!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) collectedOn!: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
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

function toAdminQuery(q: {
  view?: OrderView; stage?: QueueStage; q?: string; status?: string; paymentStatus?: string; paymentMethod?: string;
  fulfillmentStatus?: string; shipmentStatus?: string; partner?: string; courierStatus?: string; warehouseId?: string; channel?: string; fromDate?: string;
  toDate?: string; sort?: AdminOrderSort; page?: number; limit?: number;
}): AdminOrderQuery {
  return {
    view: q.view,
    // A stage only narrows the fulfillment queue.
    stage: q.view === 'queue' ? q.stage : undefined,
    search: q.q,
    status: q.status || undefined,
    paymentStatus: q.paymentStatus || undefined,
    paymentMethod: q.paymentMethod || undefined,
    fulfillmentStatus: q.fulfillmentStatus || undefined,
    shipmentStatus: q.shipmentStatus || undefined,
    courierPartner: q.partner || undefined,
    courierStatus: q.courierStatus || undefined,
    warehouseId: q.warehouseId || undefined,
    channel: q.channel || undefined,
    fromDate: q.fromDate || undefined,
    toDate: q.toDate || undefined,
    sort: q.sort,
    page: q.page,
    limit: q.limit,
  };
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
    // Invoices live in R2, not on this instance's disk — see InvoiceService.
    const { buffer, invoiceNumber } = await this.invoices.getPdfBuffer(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${invoiceNumber}.pdf"`);
    res.end(buffer);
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
    private readonly admin: OrdersAdminService,
    private readonly invoices: InvoiceService,
  ) {}

  /** Tab counts (under the active filters) and the operational cards. */
  @RequirePermissions('orders:read')
  @Get('overview')
  overview(@Query() query: AdminOrderListQuery) {
    return this.admin.overview(toAdminQuery(query));
  }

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
    return this.admin.list(toAdminQuery(query));
  }

  @RequirePermissions('orders:update')
  @Post('bulk/status')
  bulkStatus(@Body() dto: BulkStatusDto, @CurrentUser() user: JwtPayload) {
    return this.admin.bulkTransition(dto.orderIds, dto.status, user.sub, dto.notes);
  }

  @RequirePermissions('orders:cancel')
  @Post('bulk/cancel')
  bulkCancel(@Body() dto: BulkCancelDto, @CurrentUser() user: JwtPayload) {
    return this.admin.bulkCancel(dto.orderIds, user.sub, dto.reason);
  }

  @RequirePermissions('orders:read')
  @Post('export')
  exportCsv(@Body() dto: ExportOrdersDto) {
    const f = dto.filters ?? {};
    if (f.view !== undefined && !isOrderView(f.view)) throw new BadRequestException('Unknown view');
    if (f.stage !== undefined && !isQueueStage(f.stage)) throw new BadRequestException('Unknown stage');
    return this.admin.exportCsv({
      orderIds: dto.orderIds,
      query: toAdminQuery({
        ...f,
        view: f.view as OrderView | undefined,
        stage: f.stage as QueueStage | undefined,
        sort: ADMIN_SORTS.includes(f.sort as AdminOrderSort) ? (f.sort as AdminOrderSort) : undefined,
      }),
    });
  }

  @RequirePermissions('orders:read')
  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.detail(id);
  }

  @RequirePermissions('orders:read')
  @Get(':id/invoice')
  async invoice(@Param('id') id: string, @Res() res: Response) {
    // Admin path — no userId ownership check, unlike the customer-facing
    // GET /orders/:id/invoice above which scopes to the requesting customer.
    await this.orders.getOrderDetail(id);
    const { buffer, invoiceNumber } = await this.invoices.getPdfBuffer(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${invoiceNumber}.pdf"`);
    res.end(buffer);
  }

  @RequirePermissions('orders:update')
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.admin.transition(id, dto.status, user.sub, dto.notes);
  }

  @RequirePermissions('orders:cancel')
  @Post(':id/cancel')
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.orders.adminCancel(id, user.sub, dto.reason);
    return this.admin.detail(id);
  }

  /**
   * Record that a delivered COD order's cash was received. Money-state change,
   * so it takes payments:write (super-admin by default), like gateway refunds.
   */
  @RequirePermissions('payments:write')
  @Post(':id/cod-collection')
  recordCodCollection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordCodCollectionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.admin.recordCodCollection(id, user.sub, dto);
  }
}
