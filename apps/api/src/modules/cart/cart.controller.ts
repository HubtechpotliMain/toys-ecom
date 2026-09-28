import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { OptionalAuth, Public } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CartService } from './cart.service';
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

class AddCartDto { @IsUUID() variantId!: string; @IsInt() @Min(1) quantity!: number; }
class UpdateCartDto { @IsInt() @Min(1) quantity!: number; }
class MergeCartDto { @IsOptional() @IsString() guestId?: string; }
class CouponDto { @IsString() code!: string; }
class CartMetaDto {
  @IsOptional() @IsString() giftMessage?: string;
  @IsOptional() @IsString() specialInstructions?: string;
  @IsOptional() @IsBoolean() giftWrap?: boolean;
}

@ApiTags('cart')
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @OptionalAuth() @Get() get(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.getCart(user?.sub, guestId);
  }

  @OptionalAuth() @Get('preview') preview(
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
    @Query('couponCode') couponCode?: string,
    @Query('pincode') pincode?: string,
    @Query('giftWrap') giftWrap?: string,
    @Query('buyNowVariantId') buyNowVariantId?: string,
    @Query('buyNowQuantity') buyNowQuantity?: string,
  ) {
    // Buy Now never touches the persisted cart (see previewBuyNowCart) — it resolves
    // authoritative price/stock straight from the product/variant so the checkout order
    // summary can show real numbers before the shopper has an address or a session.
    if (buyNowVariantId) {
      const quantity = Math.max(1, parseInt(buyNowQuantity ?? '1', 10) || 1);
      return this.cart.previewBuyNowCart(buyNowVariantId, quantity, user?.sub, guestId, {
        couponCode,
        pincode,
        giftWrap: giftWrap === 'true',
      });
    }
    return this.cart.previewCart(user?.sub, guestId, {
      couponCode,
      pincode,
      giftWrap: giftWrap === 'true',
    });
  }

  @OptionalAuth() @Post('items') add(@Body() dto: AddCartDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.addItem(dto.variantId, dto.quantity, user?.sub, guestId);
  }

  @OptionalAuth() @Patch('items/:id') update(@Param('id') id: string, @Body() dto: UpdateCartDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.updateItem(id, dto.quantity, user?.sub, guestId);
  }

  @OptionalAuth() @Delete('items/:id') remove(@Param('id') id: string, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.removeItem(id, user?.sub, guestId);
  }

  @OptionalAuth() @Post('items/:id/save') saveForLater(@Param('id') id: string, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.saveForLater(id, user?.sub, guestId);
  }

  @OptionalAuth() @Post('saved/:id/restore') restoreSaved(@Param('id') id: string, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.restoreSavedItem(id, user?.sub, guestId);
  }

  @OptionalAuth() @Delete('saved/:id') removeSaved(@Param('id') id: string, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.removeSavedItem(id, user?.sub, guestId);
  }

  @OptionalAuth() @Post('coupon') applyCoupon(@Body() dto: CouponDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.applyCoupon(dto.code, user?.sub, guestId);
  }

  @OptionalAuth() @Delete('coupon') removeCoupon(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.removeCoupon(user?.sub, guestId);
  }

  @OptionalAuth() @Patch('meta') updateMeta(@Body() dto: CartMetaDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cart.updateMeta(dto, user?.sub, guestId);
  }

  /**
   * Guest cart adoption. Not `@OptionalAuth` — the global JwtAuthGuard applies,
   * so the owning user is always the authenticated subject and is never read
   * from the request body.
   *
   * The guest cart is identified by the `X-Guest-Id` the web proxy sets from the
   * caller's own `guest_id` cookie, in preference to `body.guestId`. A guest id
   * is a bearer capability over an anonymous cart: taking it from the header
   * means a signed-in caller can only adopt the guest cart belonging to their
   * own browser, instead of naming an arbitrary one. The body remains accepted
   * as a fallback for the mobile client, which has no cookie jar and sends the
   * id it generated itself.
   */
  @ApiBearerAuth() @Post('merge') merge(
    @CurrentUser() user: JwtPayload,
    @Body() dto: MergeCartDto,
    @GuestId() guestId?: string,
  ) {
    const resolved = guestId ?? dto.guestId;
    if (!resolved) throw new BadRequestException('A guest id is required to merge a cart');
    return this.cart.mergeCart(user.sub, resolved);
  }
}
