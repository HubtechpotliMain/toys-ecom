import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { WishlistService } from './wishlist.service';
import { IsUUID } from 'class-validator';

class AddWishlistDto { @IsUUID() variantId!: string; }

@ApiTags('wishlist')
@ApiBearerAuth()
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}
  @Get() list(@CurrentUser() user: JwtPayload) { return this.wishlist.list(user.sub); }
  @Post('items') add(@CurrentUser() user: JwtPayload, @Body() dto: AddWishlistDto) { return this.wishlist.add(user.sub, dto.variantId); }
  @Delete('items/:id') remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.wishlist.remove(user.sub, id); }
}
