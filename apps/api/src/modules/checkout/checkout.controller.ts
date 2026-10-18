import { Controller, Get, Param, Post, Body } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public, OptionalAuth } from '../../common/decorators';
import { ClientPlatform, CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CheckoutService } from './checkout.service';
import { IsEmail, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, IsBoolean } from 'class-validator';

class ValidateCheckoutDto {
  @IsObject() shippingAddress!: Record<string, unknown>;
  // billingAddress/buyNow* are sent on every /checkout/validate call (see
  // apps/web/hooks/use-checkout.ts) — with the global ValidationPipe's
  // forbidNonWhitelisted:true, omitting them here rejected every request with a
  // generic "Validation failed", blocking checkout for every shopper.
  @IsOptional() @IsObject() billingAddress?: Record<string, unknown>;
  @IsOptional() @IsString() couponCode?: string;
  @IsOptional() @IsString() pincode?: string;
  @IsOptional() @IsBoolean() giftWrap?: boolean;
  @IsOptional() @IsString() buyNowVariantId?: string;
  @IsOptional() @IsInt() buyNowQuantity?: number;
  // Lets the summary price the COD handling fee before the order is placed.
  @IsOptional() @IsEnum(['online', 'cod']) paymentMethod?: 'online' | 'cod';
}

class CreateCheckoutOrderDto extends ValidateCheckoutDto {
  @IsUUID() idempotencyKey!: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() guestPhone?: string;
  @IsOptional() @IsString() giftMessage?: string;
}

@ApiTags('checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Public()
  @OptionalAuth()
  @Post('validate')
  validate(
    @CurrentUser() user: JwtPayload | undefined,
    @GuestId() guestId: string | undefined,
    @Body() dto: ValidateCheckoutDto,
  ) {
    return this.checkout.validate(user?.sub, guestId, dto);
  }

  @Public()
  @OptionalAuth()
  @Post('orders')
  createOrder(
    @CurrentUser() user: JwtPayload | undefined,
    @GuestId() guestId: string | undefined,
    @Body() dto: CreateCheckoutOrderDto,
    @ClientPlatform() platform?: 'web' | 'ios' | 'android',
  ) {
    return this.checkout.createPendingOrder(user?.sub, guestId, dto as never, { channel: platform ?? 'web' });
  }

  @Public()
  @OptionalAuth()
  @Get('orders/:id/status')
  orderStatus(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload | undefined,
    @GuestId() guestId: string | undefined,
  ) {
    return this.checkout.getOrderStatus(id, user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Post('orders/:id/confirm-cod')
  confirmCod(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload | undefined,
    @GuestId() guestId: string | undefined,
    @Body() body: { guestPhone?: string },
  ) {
    return this.checkout.confirmCodOrder(id, user?.sub, guestId, body.guestPhone);
  }

  @Public()
  @Get('pincode/:pin')
  pincode(@Param('pin') pin: string) {
    return this.checkout.lookupPincode(pin);
  }
}
