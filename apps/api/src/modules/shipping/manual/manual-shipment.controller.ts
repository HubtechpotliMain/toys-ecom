import { Body, Controller, Get, Headers, Inject, Param, ParseUUIDPipe, Patch, Post, Put, forwardRef } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { BookManualShipmentInput, CancelManualBookingInput, EditManualBookingInput, RecordManualEventInput } from '@repo/types';
import { AdminOnly, RequirePermissions } from '../../../common/decorators';
import { CurrentUser, type JwtPayload } from '../../../common/decorators/current-user.decorator';
import { RbacService } from '../../rbac/rbac.service';
import { OrdersAdminService } from '../../orders/orders-admin.service';
import { IDEMPOTENCY_HEADER, requireIdempotencyKey } from './idempotency';
import {
  BookManualShipmentDto,
  CancelManualBookingDto,
  CorrectManualShipmentDto,
  EditManualBookingDto,
  RecordManualEventDto,
  ReplaceManualPartnersDto,
} from './manual-shipment.dto';
import { ManualShipmentService, type Actor } from './manual-shipment.service';
import { ManualShipmentEventsService } from './manual-shipment-events.service';
import { ManualShipmentViewService } from './manual-shipment-view.service';
import { ManualPartnersService } from './manual-partners.service';
import { ManualShippingFlag } from './manual-shipping.flag';

const KEY_HEADER = { name: 'Idempotency-Key', required: true, description: 'UUID made when the dialog opens; a retry with the same key returns the first result.' };

/**
 * Manual courier shipments — admin and super_admin only (orders:manual_ship;
 * corrections orders:shipment_correct). Every endpoint answers 404 while
 * manual_shipping.enabled is off. Every mutation needs an Idempotency-Key and
 * returns the refreshed admin order detail with `manualShipment`.
 */
@ApiTags('orders-admin-manual-shipping')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin')
export class ManualShipmentController {
  constructor(
    private readonly booking: ManualShipmentService,
    private readonly events: ManualShipmentEventsService,
    private readonly view: ManualShipmentViewService,
    private readonly partners: ManualPartnersService,
    private readonly flag: ManualShippingFlag,
    private readonly rbac: RbacService,
    @Inject(forwardRef(() => OrdersAdminService)) private readonly ordersAdmin: OrdersAdminService,
  ) {}

  @RequirePermissions('orders:manual_ship')
  @Get('orders/:id/manual-shipment')
  @ApiOperation({ summary: 'Manual shipment panel: eligibility, partners, copy-for-panel data, booking and audit trail' })
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    await this.flag.assertEnabled();
    return this.view.view(id, await this.actor(user));
  }

  @RequirePermissions('orders:manual_ship')
  @Post('orders/:id/manual-shipment')
  @ApiHeader(KEY_HEADER)
  @ApiOperation({ summary: 'Pack & book: record a booking made on the partner panel (+ optional later events for already-shipped orders)' })
  async book(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BookManualShipmentDto, @CurrentUser() user: JwtPayload, @Headers(IDEMPOTENCY_HEADER) key?: string) {
    const actor = await this.actor(user);
    const r = await this.booking.book(id, dto as BookManualShipmentInput, actor, requireIdempotencyKey(key));
    return this.respond(id, actor, r);
  }

  @RequirePermissions('orders:manual_ship')
  @Patch('orders/:id/manual-shipment')
  @ApiHeader(KEY_HEADER)
  @ApiOperation({ summary: 'Edit the booking (before pickup; after pickup super_admin with a reason)' })
  async edit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EditManualBookingDto, @CurrentUser() user: JwtPayload, @Headers(IDEMPOTENCY_HEADER) key?: string) {
    const actor = await this.actor(user);
    const r = await this.booking.edit(id, dto as EditManualBookingInput, actor, requireIdempotencyKey(key));
    return this.respond(id, actor, r);
  }

  @RequirePermissions('orders:manual_ship')
  @Post('orders/:id/manual-shipment/events')
  @ApiHeader(KEY_HEADER)
  @ApiOperation({ summary: 'Record a status update (picked up, in transit, out for delivery, delivery failed, delivered, RTO)' })
  async record(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordManualEventDto, @CurrentUser() user: JwtPayload, @Headers(IDEMPOTENCY_HEADER) key?: string) {
    const actor = await this.actor(user);
    const r = await this.events.record(id, dto as RecordManualEventInput, actor, requireIdempotencyKey(key));
    return this.respond(id, actor, r);
  }

  @RequirePermissions('orders:manual_ship')
  @Post('orders/:id/manual-shipment/cancel')
  @ApiHeader(KEY_HEADER)
  @ApiOperation({ summary: 'Booking cancelled on the partner panel (before pickup). The order goes back to packed.' })
  async cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelManualBookingDto, @CurrentUser() user: JwtPayload, @Headers(IDEMPOTENCY_HEADER) key?: string) {
    const actor = await this.actor(user);
    const r = await this.booking.cancel(id, dto as CancelManualBookingInput, actor, requireIdempotencyKey(key));
    return this.respond(id, actor, r);
  }

  @RequirePermissions('orders:manual_ship')
  @Post('orders/:id/manual-shipment/events/:eventId/undo')
  @ApiHeader(KEY_HEADER)
  @ApiOperation({ summary: 'Undo your own latest update within 10 minutes' })
  async undo(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @CurrentUser() user: JwtPayload,
    @Headers(IDEMPOTENCY_HEADER) key?: string,
  ) {
    const actor = await this.actor(user);
    const r = await this.events.undo(id, eventId, actor, requireIdempotencyKey(key));
    return this.respond(id, actor, r);
  }

  @RequirePermissions('orders:shipment_correct')
  @Post('orders/:id/manual-shipment/corrections')
  @ApiHeader(KEY_HEADER)
  @ApiOperation({ summary: 'Super admin: void the latest update with a reason (≥10 characters)' })
  async correct(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CorrectManualShipmentDto, @CurrentUser() user: JwtPayload, @Headers(IDEMPOTENCY_HEADER) key?: string) {
    const actor = await this.actor(user);
    const r = await this.events.correct(id, dto, actor, requireIdempotencyKey(key));
    return this.respond(id, actor, r);
  }

  @RequirePermissions('orders:manual_ship')
  @Get('settings/courier/manual-partners')
  @ApiOperation({ summary: 'Courier partners booked by hand' })
  async listPartners() {
    await this.flag.assertEnabled();
    return this.partners.list();
  }

  @RequirePermissions('orders:manual_ship')
  @Put('settings/courier/manual-partners')
  @ApiOperation({ summary: 'Replace the partner registry (validated: https URLs, {awb} templates, unique keys)' })
  async replacePartners(@Body() dto: ReplaceManualPartnersDto, @CurrentUser() user: JwtPayload) {
    await this.flag.assertEnabled();
    return this.partners.replace(dto.partners, user.sub);
  }

  private async actor(user: JwtPayload): Promise<Actor> {
    return { adminId: user.sub, canCorrect: await this.rbac.adminHasPermissions(user.sub, ['orders:shipment_correct']) };
  }

  private async respond(orderId: string, actor: Actor, r: { replayed: boolean; warnings: string[] }) {
    const [detail, manualShipment] = await Promise.all([this.ordersAdmin.detail(orderId), this.view.view(orderId, actor)]);
    return { ...detail, manualShipment, replayed: r.replayed, warnings: r.warnings };
  }
}
