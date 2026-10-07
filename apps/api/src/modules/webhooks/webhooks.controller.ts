import { Body, Controller, ForbiddenException, Headers, Post, Req } from '@nestjs/common';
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
  cashfree(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, unknown>,
    @Headers('x-webhook-signature') signature: string,
    @Headers('x-webhook-timestamp') timestamp: string,
  ) {
    const rawBody = req.rawBody?.toString() ?? JSON.stringify(body);
    return this.payments.handleWebhook(body, signature ?? '', rawBody, timestamp ?? undefined);
  }

  /**
   * Shiprocket tracking webhook.
   *
   * Registered at `/webhooks/logistics`, not `/webhooks/shiprocket`: Shiprocket's
   * own webhook form refuses a URL containing "shiprocket", "kartrocket", "sr" or
   * "kr", so the provider's name cannot appear in the path it calls.
   *
   * `/webhooks/shiprocket` is kept as an alias so any already-registered endpoint
   * keeps working; both run the same handler.
   *
   * Authentication is the static token Shiprocket is configured to send (it does
   * not sign bodies) — see shipping/webhook-auth.ts.
   */
  @Post(['logistics', 'shiprocket'])
  shiprocket(@Req() req: Request, @Body() body: Record<string, unknown>) {
    if (!this.shipping.verifyWebhookToken(req.headers as Record<string, string | string[] | undefined>)) {
      throw new ForbiddenException('Invalid webhook token');
    }
    return this.shipping.handleWebhook(body);
  }
}
