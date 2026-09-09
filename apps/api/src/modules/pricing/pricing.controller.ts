import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { PricingService } from './pricing.service';
import { MarketingService } from '../marketing/marketing.service';
import { CreateCouponDto, UpdateCouponDto } from '../marketing/dto/coupon.dto';
import { IsNumber, IsString } from 'class-validator';

class ValidateCouponDto { @IsString() code!: string; @IsNumber() subtotal!: number; }

@ApiTags('pricing')
@Controller()
export class PricingController {
  constructor(
    private readonly pricing: PricingService,
    private readonly marketing: MarketingService,
  ) {}

  @Public() @Post('coupons/validate') validate(@Body() dto: ValidateCouponDto, @CurrentUser() user?: JwtPayload) {
    return this.pricing.validateCoupon(dto.code, dto.subtotal, user?.sub);
  }

  @Public() @Get('coupons/available') availableCoupons() {
    return this.pricing.listActiveCoupons(10);
  }

  // ─── Admin coupons (legacy route, kept for the /coupons admin page) ─────────
  // Same DTOs, same service, same table as /admin/marketing/coupons: the two
  // admin pages are two doors into one coupon system, never two systems.
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:read')
  @Get('admin/coupons')
  list(@Query('q') q?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.marketing.listCoupons({ q, page: page ? Number(page) : 1, limit: limit ? Number(limit) : 50 });
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write')
  @Post('admin/coupons')
  create(@Body() body: CreateCouponDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.createCoupon(body as unknown as Record<string, unknown>, admin.sub);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write')
  @Patch('admin/coupons/:id')
  update(@Param('id') id: string, @Body() body: UpdateCouponDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.updateCoupon(id, body as unknown as Record<string, unknown>, admin.sub);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write')
  @Delete('admin/coupons/:id')
  delete(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.marketing.deleteCoupon(id, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write')
  @Patch('admin/pricing/variants/bulk')
  bulkVariantPricing(@Body() body: { items: Array<{ variantId: string; price?: string; compareAtPrice?: string | null; mrp?: string | null; costPrice?: string | null; reason?: string }> }, @CurrentUser() admin: JwtPayload) {
    return this.pricing.bulkUpdateVariantPricing(body.items ?? [], admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:read')
  @Get('admin/pricing/variants/:variantId/schedules')
  schedules(@Param('variantId') variantId: string) {
    return this.pricing.listVariantSchedules(variantId);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write')
  @Post('admin/pricing/variants/:variantId/schedules')
  createSchedule(@Param('variantId') variantId: string, @Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.pricing.createVariantSchedule({
      variantId,
      name: (body.name as string | undefined) ?? undefined,
      price: String(body.price ?? ''),
      compareAtPrice: (body.compareAtPrice as string | null | undefined) ?? null,
      startsAt: String(body.startsAt ?? ''),
      endsAt: (body.endsAt as string | null | undefined) ?? null,
      priority: body.priority !== undefined ? Number(body.priority) : undefined,
    }, admin.sub);
  }
}
