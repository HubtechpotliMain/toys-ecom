import { Controller, Get, Param, Post, Body } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public, OptionalAuth } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CheckoutService } from './checkout.service';
import { IsEmail, IsEnum, IsObject, IsOptional, IsString, IsUUID, IsBoolean } from 'class-validator';

class ValidateCheckoutDto {
  @IsObject() shippingAddress!: Record<string, unknown>;
  @IsOptional() @IsString() couponCode?: string;
  @IsOptional() @IsString() pincode?: string;
  @IsOptional() @IsBoolean() giftWrap?: boolean;
}

class CreateCheckoutOrderDto extends ValidateCheckoutDto {
  @IsOptional() @IsObject() billingAddress?: Record<string, unknown>;
  @IsUUID() idempotencyKey!: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsEmail() guestEmail?: string;
  @IsOptional() @IsEnum(['online', 'cod']) paymentMethod?: 'online' | 'cod';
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
  ) {
    return this.checkout.createPendingOrder(user?.sub, guestId, dto as never);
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
    @Body() body: { guestEmail?: string },
  ) {
    return this.checkout.confirmCodOrder(id, user?.sub, guestId, body.guestEmail);
  }

  @Public()
  @Get('pincode/:pin')
  pincode(@Param('pin') pin: string) {
    return this.checkout.lookupPincode(pin);
  }
}
