import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CartService } from './cart.service';
import { IsInt, IsString, IsUUID, Min } from 'class-validator';

class AddCartDto { @IsUUID() variantId!: string; @IsInt() @Min(1) quantity!: number; }
class UpdateCartDto { @IsInt() @Min(1) quantity!: number; }
class MergeCartDto { @IsString() guestId!: string; }

@ApiTags('cart')
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Public() @Get() get(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.getCart(user?.sub, guestId); }
  @Public() @Post('items') add(@Body() dto: AddCartDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.addItem(dto.variantId, dto.quantity, user?.sub, guestId); }
  @Public() @Patch('items/:id') update(@Param('id') id: string, @Body() dto: UpdateCartDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.updateItem(id, dto.quantity, user?.sub, guestId); }
  @Public() @Delete('items/:id') remove(@Param('id') id: string, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.removeItem(id, user?.sub, guestId); }
  @ApiBearerAuth() @Post('merge') merge(@CurrentUser() user: JwtPayload, @Body() dto: MergeCartDto) { return this.cart.mergeCart(user.sub, dto.guestId); }
}
