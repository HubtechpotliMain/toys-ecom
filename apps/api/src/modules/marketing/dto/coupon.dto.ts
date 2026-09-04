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
  MaxLength,
  Min,
} from 'class-validator';
import { COUPON_CATEGORIES, COUPON_TYPES } from '../marketing.constants';

/**
 * The one coupon write contract. Both admin routes — `/admin/coupons`
 * (pricing controller, the older page) and `/admin/marketing/coupons`
 * (marketing controller) — validate against these classes and hand the body
 * to MarketingService, so the two admin pages can never disagree about what
 * a valid coupon is.
 */
export type CouponType = (typeof COUPON_TYPES)[number];
export { COUPON_CATEGORIES, COUPON_TYPES };

export class CreateCouponDto {
  @Matches(/^[A-Za-z0-9_-]{3,50}$/, { message: 'code must be 3-50 alphanumeric/underscore/hyphen characters' })
  code!: string;
  @IsOptional() @IsString() @MaxLength(150) name?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsIn(COUPON_TYPES) type!: CouponType;
  @IsOptional() @IsIn(COUPON_CATEGORIES) category?: (typeof COUPON_CATEGORIES)[number];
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

export class UpdateCouponDto {
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{3,50}$/) code?: string;
  @IsOptional() @IsString() @MaxLength(150) name?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsIn(COUPON_TYPES) type?: CouponType;
  @IsOptional() @IsIn(COUPON_CATEGORIES) category?: (typeof COUPON_CATEGORIES)[number];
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
