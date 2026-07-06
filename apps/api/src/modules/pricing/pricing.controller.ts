import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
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
}
