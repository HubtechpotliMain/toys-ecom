import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { OptionalAuth, Public } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { WishlistService } from './wishlist.service';
import { IsArray, IsOptional, IsUUID } from 'class-validator';

class AddWishlistDto {
  @IsUUID() variantId!: string;
}
class MergeWishlistDto {
  // Use version-agnostic @IsUUID() — variant IDs are generated server-side
  // (Node crypto.randomUUID() = v4) but the add endpoint only validates
  // @IsUUID() (any version), so locally-cached guest items might be any version.
  @IsOptional() @IsArray() @IsUUID(undefined, { each: true }) variantIds?: string[];
  @IsOptional() guestId?: string;
}

@ApiTags('wishlist')
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Public()
  @OptionalAuth()
  @Get()
  list(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.wishlist.list(user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Post('items')
  add(
    @Body() dto: AddWishlistDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.wishlist.add(dto.variantId, user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Delete('items/:id')
  remove(
    @Param('id') id: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.wishlist.remove(id, user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Post('items/:id/move-to-cart')
  moveToCart(
    @Param('id') id: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.wishlist.moveToCart(id, user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Post('clear')
  clear(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.wishlist.clear(user?.sub, guestId);
  }

  @ApiBearerAuth()
  @Post('merge')
  merge(
    @CurrentUser() user: JwtPayload,
    @Body() dto: MergeWishlistDto,
    @GuestId() guestId?: string,
  ) {
    return this.wishlist.merge(user.sub, dto.variantIds ?? [], dto.guestId ?? guestId);
  }

  @Public()
  @Get('share/:token')
  share(@Param('token') token: string) {
    return this.wishlist.getByShareToken(token);
  }
}
