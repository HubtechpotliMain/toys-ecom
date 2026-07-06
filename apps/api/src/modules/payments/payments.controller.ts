import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { PaymentsService } from './payments.service';
import { IsNumber, IsOptional, IsUUID } from 'class-validator';

class RefundDto { @IsOptional() @IsNumber() amount?: number; }

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('session/:orderId') createSession(@CurrentUser() user: JwtPayload, @Param('orderId') orderId: string) {
    return this.payments.createPaymentSession(orderId, user.sub);
  }

  @Public() @Get('callback') callback(@Query('order_id') orderId: string) {
    return { orderId, status: 'processing' };
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('payments:write')
  @Post('admin/refund/:orderId') refund(@Param('orderId') orderId: string, @Body() dto: RefundDto) {
    return this.payments.refund(orderId, dto.amount);
  }
}
