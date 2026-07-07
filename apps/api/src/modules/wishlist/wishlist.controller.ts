import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { WishlistService } from './wishlist.service';
import { IsArray, IsUUID } from 'class-validator';

class AddWishlistDto { @IsUUID() variantId!: string; }
class MergeWishlistDto { @IsArray() @IsUUID('4', { each: true }) variantIds!: string[]; }

@ApiTags('wishlist')
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @ApiBearerAuth() @Get() list(@CurrentUser() user: JwtPayload) { return this.wishlist.list(user.sub); }
  @ApiBearerAuth() @Post('items') add(@CurrentUser() user: JwtPayload, @Body() dto: AddWishlistDto) { return this.wishlist.add(user.sub, dto.variantId); }
  @ApiBearerAuth() @Delete('items/:id') remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.wishlist.remove(user.sub, id); }
  @ApiBearerAuth() @Post('items/:id/move-to-cart') moveToCart(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.wishlist.moveToCart(user.sub, id); }
  @ApiBearerAuth() @Post('clear') clear(@CurrentUser() user: JwtPayload) { return this.wishlist.clear(user.sub); }
  @ApiBearerAuth() @Post('merge') merge(@CurrentUser() user: JwtPayload, @Body() dto: MergeWishlistDto) { return this.wishlist.merge(user.sub, dto.variantIds); }
  @Public() @Get('share/:token') share(@Param('token') token: string) { return this.wishlist.getByShareToken(token); }
}
