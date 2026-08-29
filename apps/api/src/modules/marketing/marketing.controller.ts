import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { MarketingService } from './marketing.service';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class LineItemDto {
  @IsString() productId!: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsString() brandId?: string;
  @IsString() price!: string;
  @IsNumber() quantity!: number;
}

class ValidateCouponDto {
  @IsString() code!: string;
  @IsNumber() subtotal!: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => LineItemDto)
  lineItems?: LineItemDto[];
}

const COUPON_TYPES = ['fixed', 'percentage', 'free_shipping', 'buy_x_get_y'] as const;

class CreateCouponDto {
  @Matches(/^[A-Za-z0-9_-]{3,50}$/, { message: 'code must be 3-50 alphanumeric/underscore/hyphen characters' })
  code!: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsIn(COUPON_TYPES) type!: (typeof COUPON_TYPES)[number];
  @IsOptional() @IsString() category?: string;
  // Non-negative always; the percentage<=100 rule is enforced in
  // MarketingService (can't express "conditional on `type`" with a plain
  // @Max here without disabling validation for non-percentage coupons too —
  // class-validator's @ValidateIf disables ALL other validators on the
  // property when its condition is false, not just the ones after it).
  @IsNumber() @Min(0) value!: number;
  @IsOptional() @IsNumber() @Min(0) minOrderAmount?: number;
  @IsOptional() @IsNumber() @Min(0) maxDiscount?: number;
  @IsOptional() @IsInt() @IsPositive() usageLimit?: number;
  @IsOptional() @IsInt() @IsPositive() perUserLimit?: number;
  @IsOptional() @IsBoolean() isStackable?: boolean;
  @IsOptional() @IsString() stackGroup?: string;
  @IsOptional() @IsInt() @IsPositive() buyX?: number;
  @IsOptional() @IsInt() @IsPositive() getY?: number;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() applicability?: Array<{ entityType: string; entityId: string }>;
}

class UpdateCouponDto {
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{3,50}$/) code?: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsIn(COUPON_TYPES) type?: (typeof COUPON_TYPES)[number];
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsNumber() @Min(0) value?: number;
  @IsOptional() @IsNumber() @Min(0) minOrderAmount?: number;
  @IsOptional() @IsNumber() @Min(0) maxDiscount?: number;
  @IsOptional() @IsInt() @IsPositive() usageLimit?: number;
  @IsOptional() @IsInt() @IsPositive() perUserLimit?: number;
  @IsOptional() @IsBoolean() isStackable?: boolean;
  @IsOptional() @IsString() stackGroup?: string;
  @IsOptional() @IsInt() @IsPositive() buyX?: number;
  @IsOptional() @IsInt() @IsPositive() getY?: number;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() applicability?: Array<{ entityType: string; entityId: string }>;
}

const DISCOUNT_TYPES = ['fixed', 'percentage'] as const;

class CreatePromotionDto {
  @IsString() @MinLength(1) name!: string;
  @Matches(/^[a-z0-9-]{3,255}$/, { message: 'slug must be lowercase alphanumeric/hyphen' })
  slug!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() promotionType?: string;
  @IsIn(DISCOUNT_TYPES) discountType!: (typeof DISCOUNT_TYPES)[number];
  @IsNumber() @Min(0) discountValue!: number;
  @IsOptional() @IsNumber() @Min(0) minOrderAmount?: number;
  @IsOptional() @IsNumber() @Min(0) maxDiscount?: number;
  @IsOptional() @IsInt() @Min(0) priority?: number;
  @IsOptional() @IsString() bannerImageUrl?: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() productIds?: string[];
}

class UpdatePromotionDto {
  @IsOptional() @IsString() @MinLength(1) name?: string;
  @IsOptional() @Matches(/^[a-z0-9-]{3,255}$/) slug?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() promotionType?: string;
  @IsOptional() @IsIn(DISCOUNT_TYPES) discountType?: (typeof DISCOUNT_TYPES)[number];
  @IsOptional() @IsNumber() @Min(0) discountValue?: number;
  @IsOptional() @IsNumber() @Min(0) minOrderAmount?: number;
  @IsOptional() @IsNumber() @Min(0) maxDiscount?: number;
  @IsOptional() @IsInt() @Min(0) priority?: number;
  @IsOptional() @IsString() bannerImageUrl?: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() productIds?: string[];
}

@ApiTags('marketing')
@Controller()
export class MarketingController {
  constructor(private readonly marketing: MarketingService) {}

  // ─── Public ────────────────────────────────────────────────────────────────

  @Public()
  @Post('marketing/coupons/validate')
  @ApiOperation({ summary: 'Validate a coupon against cart context' })
  validateCoupon(@Body() dto: ValidateCouponDto, @CurrentUser() user?: JwtPayload) {
    return this.marketing.validateCoupon(
      dto.code,
      dto.subtotal,
      user?.sub,
      dto.lineItems ?? [],
    );
  }

  @Public()
  @Get('marketing/promotions/active')
  @ApiOperation({ summary: 'List active promotions' })
  activePromotions(@Query('type') type?: string, @Query('limit') limit?: string) {
    return this.marketing.listActivePromotions(type, limit ? Number(limit) : undefined);
  }

  @Public()
  @Get('marketing/promotions/:slug')
  @ApiOperation({ summary: 'Get promotion by slug' })
  promotionBySlug(@Param('slug') slug: string) {
    return this.marketing.getPromotionBySlug(slug);
  }

  // ─── Admin Overview ────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/overview')
  @ApiOperation({ summary: 'Marketing platform overview stats' })
  overview() {
    return this.marketing.getOverview();
  }

  // ─── Admin Coupons ─────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/coupons')
  listCoupons(@Query('q') q?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.marketing.listCoupons({ q, page: page ? Number(page) : 1, limit: limit ? Number(limit) : 50 });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/coupons/:id')
  getCoupon(@Param('id') id: string) {
    return this.marketing.getCoupon(id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Post('admin/marketing/coupons')
  createCoupon(@Body() body: CreateCouponDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.createCoupon(body as unknown as Record<string, unknown>, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Patch('admin/marketing/coupons/:id')
  updateCoupon(@Param('id') id: string, @Body() body: UpdateCouponDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.updateCoupon(id, body as unknown as Record<string, unknown>, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Delete('admin/marketing/coupons/:id')
  deleteCoupon(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.marketing.deleteCoupon(id, admin.sub);
  }

  // ─── Admin Promotions ──────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/promotions')
  listPromotions(@Query('q') q?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.marketing.listPromotions({ q, page: page ? Number(page) : 1, limit: limit ? Number(limit) : 50 });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/promotions/:id')
  getPromotion(@Param('id') id: string) {
    return this.marketing.getPromotion(id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Post('admin/marketing/promotions')
  createPromotion(@Body() body: CreatePromotionDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.createPromotion(body as unknown as Record<string, unknown>, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Patch('admin/marketing/promotions/:id')
  updatePromotion(@Param('id') id: string, @Body() body: UpdatePromotionDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.updatePromotion(id, body as unknown as Record<string, unknown>, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Delete('admin/marketing/promotions/:id')
  deletePromotion(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.marketing.deletePromotion(id, admin.sub);
  }

  // ─── Admin Analytics ───────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/analytics/dashboard')
  analyticsDashboard(@Query('days') days?: string) {
    return this.marketing.getAnalyticsDashboard(days ? Number(days) : 30);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/analytics/roi')
  roiReport(@Query('days') days?: string) {
    return this.marketing.getRoiReport(days ? Number(days) : 30);
  }

  // ─── Admin Segments & Automations ──────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/segments')
  listSegments() {
    return this.marketing.listSegments();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/automation')
  listAutomations() {
    return this.marketing.listAutomations();
  }

  // ─── Admin A/B Tests ───────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/ab-tests')
  listAbTests() {
    return this.marketing.listAbTests();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/ab-tests/:slug')
  getAbTest(@Param('slug') slug: string) {
    return this.marketing.getAbTest(slug);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:read')
  @Get('admin/marketing/ab-tests/:slug/winner')
  abTestWinner(@Param('slug') slug: string) {
    return this.marketing.getAbTestWinner(slug);
  }

  // ─── Admin AI Marketing ────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Post('admin/marketing/ai/campaign')
  aiCampaign(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.marketing.generateCampaignPackage(body as never, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Post('admin/marketing/ai/segments')
  aiSegments(@Body() body: { goal: string; existingSegments?: string }, @CurrentUser() admin: JwtPayload) {
    return this.marketing.suggestSegments(body.goal, admin.sub, body.existingSegments);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Post('admin/marketing/ai/offers')
  aiOffers(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.marketing.suggestOffers(body as never, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Post('admin/marketing/ai/copy')
  aiCopy(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.marketing.generateCampaignCopy(body as never, admin.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('marketing:write')
  @Post('admin/marketing/ai/email')
  aiEmail(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.marketing.generateEmailCopy(body as never, admin.sub);
  }
}
