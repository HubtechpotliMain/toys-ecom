import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminOnly, Public, OptionalAuth, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { PaymentsService } from './payments.service';
import { IsEmail, IsNumber, IsOptional, IsString } from 'class-validator';

class RefundDto { @IsOptional() @IsNumber() amount?: number; }
/**
 * Deliberately carries no cart/pricing inputs. It used to accept
 * `buyNowVariantId`/`buyNowQuantity`, which PaymentsService fed into a cart
 * preview whose total then OVERWROTE the stored order total — making the
 * amount charged attacker-controlled after checkout. What we charge now comes
 * solely from the order row. See createPaymentSession().
 */
class SessionDto {
  @IsOptional() @IsString() guestPhone?: string;
}

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @OptionalAuth()
  @Post('session/:orderId')
  createSession(
    @CurrentUser() user: JwtPayload | undefined,
    @Param('orderId') orderId: string,
    @Body() body: SessionDto,
  ) {
    return this.payments.createPaymentSession(orderId, user?.sub, body.guestPhone);
  }

  @Public()
  @OptionalAuth()
  @Get('verify/:orderId')
  verify(
    @CurrentUser() user: JwtPayload | undefined,
    @Param('orderId') orderId: string,
    @Query('guestPhone') guestPhone?: string,
  ) {
    return this.payments.verifyPayment(orderId, user?.sub, guestPhone);
  }

  @Public()
  @Get('callback')
  async callback(@Query('order_id') cfOrderId: string, @Res() res: Response) {
    const webUrl = process.env.CORS_ORIGINS?.split(',')[0]?.trim() ?? 'http://localhost:3000';
    if (!cfOrderId) {
      res.redirect(`${webUrl}/checkout/failure`);
      return;
    }
    res.redirect(`${webUrl}/checkout/callback?order_id=${encodeURIComponent(cfOrderId)}`);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('payments:write')
  @Post('admin/refund/:orderId')
  refund(@Param('orderId') orderId: string, @Body() dto: RefundDto) {
    return this.payments.refund(orderId, dto.amount);
  }
}
