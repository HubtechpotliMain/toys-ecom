import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { PricingService } from './pricing.service';
import { IsNumber, IsString } from 'class-validator';

class ValidateCouponDto { @IsString() code!: string; @IsNumber() subtotal!: number; }

@ApiTags('pricing')
@Controller()
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Public() @Post('coupons/validate') validate(@Body() dto: ValidateCouponDto, @CurrentUser() user?: JwtPayload) {
    return this.pricing.validateCoupon(dto.code, dto.subtotal, user?.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:read') @Get('admin/coupons') list() { return this.pricing.listCoupons(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write') @Post('admin/coupons') create(@Body() body: Record<string, unknown>) { return this.pricing.createCoupon(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write') @Patch('admin/coupons/:id') update(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.pricing.updateCoupon(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write') @Delete('admin/coupons/:id') delete(@Param('id') id: string) { return this.pricing.deleteCoupon(id); }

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
