import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { PaymentsService } from '../payments/payments.service';
import { ShippingService } from '../shipping/shipping.service';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';

@ApiTags('webhooks')
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly shipping: ShippingService,
  ) {}

  @Post('cashfree')
  cashfree(@Req() req: RawBodyRequest<Request>, @Body() body: Record<string, unknown>, @Headers('x-webhook-signature') signature: string) {
    const rawBody = req.rawBody?.toString() ?? JSON.stringify(body);
    return this.payments.handleWebhook(body, signature ?? '', rawBody);
  }

  @Post('shiprocket')
  shiprocket(@Body() body: Record<string, unknown>) {
    return this.shipping.handleWebhook(body);
  }
}
