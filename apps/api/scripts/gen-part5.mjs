import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const modules = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'modules');
const created = [];
function w(rel, c) {
  const f = path.join(modules, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, c.trimStart() + '\n');
  created.push(`src/modules/${rel}`);
}

// PAYMENTS
w('payments/payments.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { cashfreeWebhooks, createDatabase, paymentLogs, transactions } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class PaymentsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  createTransaction(d: typeof transactions.$inferInsert) { return this.db.insert(transactions).values(d).returning(); }
  findTransaction(id: string) { return this.db.select().from(transactions).where(eq(transactions.id, id)).limit(1); }
  findByOrder(orderId: string) { return this.db.select().from(transactions).where(eq(transactions.orderId, orderId)).limit(1); }
  findByCashfreeOrder(id: string) { return this.db.select().from(transactions).where(eq(transactions.cashfreeOrderId, id)).limit(1); }
  updateTransaction(id: string, d: Partial<typeof transactions.$inferInsert>) { return this.db.update(transactions).set({ ...d, updatedAt: new Date() }).where(eq(transactions.id, id)).returning(); }
  logPayment(d: typeof paymentLogs.$inferInsert) { return this.db.insert(paymentLogs).values(d); }
  saveWebhook(d: typeof cashfreeWebhooks.$inferInsert) { return this.db.insert(cashfreeWebhooks).values(d).returning(); }
  findWebhook(eventId: string) { return this.db.select().from(cashfreeWebhooks).where(eq(cashfreeWebhooks.eventId, eventId)).limit(1); }
}`);

w('payments/payments.service.ts', `import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { PaymentsRepository } from './payments.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { AppConfigService } from '../../config/config.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly repo: PaymentsRepository,
    private readonly orders: OrdersRepository,
    private readonly config: AppConfigService,
  ) {}

  private headers() {
    const { appId, secretKey } = this.config.cashfree;
    if (!appId || !secretKey) throw new BadRequestException('Cashfree not configured');
    return { 'Content-Type': 'application/json', 'x-client-id': appId, 'x-client-secret': secretKey, 'x-api-version': '2023-08-01' };
  }

  async createPaymentSession(orderId: string, userId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order || order.userId !== userId) throw new NotFoundException('Order not found');
    if (order.paymentStatus === 'captured') throw new BadRequestException('Order already paid');

    const cfOrderId = \`cf_\${order.orderNumber}\`;
    const body = {
      order_id: cfOrderId, order_amount: parseFloat(order.totalAmount), order_currency: order.currency,
      customer_details: { customer_id: userId, customer_email: (order.shippingAddress as { email?: string }).email ?? 'customer@example.com' },
      order_meta: { return_url: \`\${this.config.apiUrl}/v1/payments/callback?order_id={order_id}\` },
    };

    const res = await fetch(\`\${this.config.cashfree.baseUrl}/orders\`, { method: 'POST', headers: this.headers(), body: JSON.stringify(body) });
    const data = await res.json() as Record<string, string>;
    if (!res.ok) throw new BadRequestException(data.message ?? 'Payment session creation failed');

    const [txn] = await this.repo.createTransaction({
      orderId, cashfreeOrderId: cfOrderId, amount: order.totalAmount, currency: order.currency,
      status: 'pending', paymentSessionId: data.payment_session_id,
    });
    await this.repo.logPayment({ transactionId: txn!.id, orderId, event: 'create_session', status: 'pending', responsePayload: data });

    return { paymentSessionId: data.payment_session_id, orderId: cfOrderId, transactionId: txn!.id };
  }

  verifyWebhookSignature(rawBody: string, signature: string) {
    const secret = this.config.cashfree.webhookSecret;
    if (!secret) return false;
    const expected = createHmac('sha256', secret).update(rawBody).digest('base64');
    return expected === signature;
  }

  async handleWebhook(payload: Record<string, unknown>, signature: string, rawBody: string) {
    const valid = this.verifyWebhookSignature(rawBody, signature);
    const eventId = String(payload.event_id ?? payload.order_id ?? Date.now());
    const [existing] = await this.repo.findWebhook(eventId);
    if (existing) return { processed: false, reason: 'duplicate' };

    const eventType = String(payload.type ?? payload.event ?? 'unknown');
    const orderData = payload.data as Record<string, unknown> | undefined;
    const cfOrderId = String(orderData?.order?.order_id ?? payload.order_id ?? '');

    await this.repo.saveWebhook({ eventId, eventType, payload, signatureValid: valid, orderId: null });

    if (!valid) return { processed: false, reason: 'invalid_signature' };

    const [txn] = await this.repo.findByCashfreeOrder(cfOrderId);
    if (!txn) return { processed: false, reason: 'transaction_not_found' };

    const paymentStatus = String(orderData?.payment?.payment_status ?? 'SUCCESS');
    if (paymentStatus === 'SUCCESS' || eventType.includes('SUCCESS')) {
      await this.repo.updateTransaction(txn.id, { status: 'captured', cashfreePaymentId: String(orderData?.payment?.cf_payment_id ?? '') });
      await this.orders.update(txn.orderId, { paymentStatus: 'captured', status: 'confirmed' });
    } else if (paymentStatus === 'FAILED') {
      await this.repo.updateTransaction(txn.id, { status: 'failed' });
      await this.orders.update(txn.orderId, { paymentStatus: 'failed' });
    }

    await this.repo.logPayment({ transactionId: txn.id, orderId: txn.orderId, event: eventType, status: paymentStatus, requestPayload: payload });
    return { processed: true };
  }

  async refund(orderId: string, amount?: number) {
    const [txn] = await this.repo.findByOrder(orderId);
    if (!txn?.cashfreeOrderId) throw new NotFoundException('Transaction not found');
    const refundAmount = amount ?? parseFloat(txn.amount);
    const body = { refund_amount: refundAmount, refund_id: \`refund_\${orderId}_\${Date.now()}\`, refund_note: 'Customer refund' };
    const res = await fetch(\`\${this.config.cashfree.baseUrl}/orders/\${txn.cashfreeOrderId}/refunds\`, { method: 'POST', headers: this.headers(), body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new BadRequestException((data as { message?: string }).message ?? 'Refund failed');
    await this.repo.updateTransaction(txn.id, { status: 'refunded' });
    await this.orders.update(orderId, { paymentStatus: 'refunded', status: 'refunded' });
    return data;
  }
}`);

w('payments/payments.controller.ts', `import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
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
}`);

w('payments/payments.module.ts', `import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { OrdersModule } from '../orders/orders.module';
@Module({ imports: [OrdersModule], controllers: [PaymentsController], providers: [PaymentsService, PaymentsRepository], exports: [PaymentsService] })
export class PaymentsModule {}`);

// SHIPPING
w('shipping/shipping.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { createDatabase, shiprocketOrders, shiprocketTracking } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ShippingRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof shiprocketOrders.$inferInsert) { return this.db.insert(shiprocketOrders).values(d).returning(); }
  findByOrder(orderId: string) { return this.db.select().from(shiprocketOrders).where(eq(shiprocketOrders.orderId, orderId)).limit(1); }
  findByAwb(awb: string) { return this.db.select().from(shiprocketOrders).where(eq(shiprocketOrders.awbCode, awb)).limit(1); }
  update(id: string, d: Partial<typeof shiprocketOrders.$inferInsert>) { return this.db.update(shiprocketOrders).set({ ...d, updatedAt: new Date() }).where(eq(shiprocketOrders.id, id)).returning(); }
  addTracking(d: typeof shiprocketTracking.$inferInsert) { return this.db.insert(shiprocketTracking).values(d); }
  getTracking(shiprocketOrderId: string) { return this.db.select().from(shiprocketTracking).where(eq(shiprocketTracking.shiprocketOrderId, shiprocketOrderId)).orderBy(desc(shiprocketTracking.timestamp)); }
}`);

w('shipping/shipping.service.ts', `import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ShippingRepository } from './shipping.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { AppConfigService } from '../../config/config.service';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';

@Injectable()
export class ShippingService {
  private token: string | null = null;

  constructor(
    private readonly repo: ShippingRepository,
    private readonly orders: OrdersRepository,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {}

  private async authenticate() {
    const cached = await this.redis.get('shiprocket:token');
    if (cached) { this.token = cached; return this.token; }
    const { email, password } = this.config.shiprocket;
    if (!email || !password) throw new BadRequestException('Shiprocket not configured');
    const res = await fetch(\`\${this.config.shiprocket.baseUrl}/auth/login\`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json() as { token?: string };
    if (!data.token) throw new BadRequestException('Shiprocket auth failed');
    this.token = data.token;
    await this.redis.set('shiprocket:token', data.token, CACHE_TTL.MEDIUM);
    return this.token;
  }

  private async api(path: string, options: RequestInit = {}) {
    const token = await this.authenticate();
    const res = await fetch(\`\${this.config.shiprocket.baseUrl}\${path}\`, {
      ...options, headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${token}\`, ...(options.headers as Record<string, string>) },
    });
    return res.json();
  }

  async getRates(pickupPincode: string, deliveryPincode: string, weight: number, cod = false) {
    return this.api('/courier/serviceability/', {
      method: 'GET',
    }).catch(async () => {
      const token = await this.authenticate();
      const url = \`\${this.config.shiprocket.baseUrl}/courier/serviceability/?pickup_postcode=\${pickupPincode}&delivery_postcode=\${deliveryPincode}&weight=\${weight}&cod=\${cod ? 1 : 0}\`;
      const res = await fetch(url, { headers: { Authorization: \`Bearer \${token}\` } });
      return res.json();
    });
  }

  async createShipment(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const addr = order.shippingAddress as Record<string, string>;
    const items = await this.orders.getItems(orderId);
    const payload = {
      order_id: order.orderNumber, order_date: order.createdAt.toISOString().split('T')[0],
      pickup_location: 'Primary', billing_customer_name: addr.fullName, billing_last_name: '',
      billing_address: addr.line1, billing_city: addr.city, billing_pincode: addr.postalCode,
      billing_state: addr.state, billing_country: addr.country ?? 'IN', billing_email: 'customer@example.com',
      billing_phone: addr.phone, shipping_is_billing: true, order_items: items.map((i) => ({
        name: i.productName, sku: i.variantSku, units: i.quantity, selling_price: parseFloat(i.unitPrice),
      })), payment_method: 'Prepaid', sub_total: parseFloat(order.subtotal), length: 10, breadth: 10, height: 10, weight: 0.5,
    };
    const data = await this.api('/orders/create/adhoc', { method: 'POST', body: JSON.stringify(payload) }) as Record<string, unknown>;
    const [sr] = await this.repo.create({ orderId, shiprocketOrderId: String(data.order_id ?? ''), status: 'created' });
    return { shiprocketOrder: sr, response: data };
  }

  async assignAwb(shiprocketOrderId: string, courierId: number) {
    const data = await this.api('/courier/assign/awb', { method: 'POST', body: JSON.stringify({ shipment_id: shiprocketOrderId, courier_id: courierId }) }) as Record<string, string>;
    const awb = data.response?.data?.awb_code ?? data.awb_code;
    const [sr] = await this.repo.findByOrder(shiprocketOrderId);
    if (sr && awb) await this.repo.update(sr.id, { awbCode: awb, courierName: data.courier_name, status: 'awb_assigned' });
    return data;
  }

  async track(awb: string) {
    const [sr] = await this.repo.findByAwb(awb);
    if (!sr) throw new NotFoundException('Shipment not found');
    const history = await this.repo.getTracking(sr.id);
    const data = await this.api(\`/courier/track/awb/\${awb}\`);
    return { awb, status: sr.status, history, live: data };
  }

  async handleWebhook(payload: Record<string, unknown>) {
    const awb = String(payload.awb ?? '');
    const [sr] = await this.repo.findByAwb(awb);
    if (!sr) return { processed: false };
    const status = String(payload.current_status ?? payload.status ?? 'updated');
    await this.repo.update(sr.id, { status });
    await this.repo.addTracking({ shiprocketOrderId: sr.id, status, location: String(payload.location ?? ''), activity: String(payload.activity ?? ''), timestamp: new Date(), rawPayload: payload });
    await this.orders.update(sr.orderId, { fulfillmentStatus: status.includes('Delivered') ? 'delivered' : 'shipped', status: status.includes('Delivered') ? 'delivered' : 'shipped' });
    return { processed: true };
  }
}`);

w('shipping/shipping.controller.ts', `import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { ShippingService } from './shipping.service';
import { IsNumber, IsString } from 'class-validator';

class RatesQueryDto { @IsString() pickupPincode!: string; @IsString() deliveryPincode!: string; @IsNumber() weight!: number; }

@ApiTags('shipping')
@Controller('shipping')
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Public() @Get('rates') rates(@Query() q: RatesQueryDto) { return this.shipping.getRates(q.pickupPincode, q.deliveryPincode, q.weight); }
  @Public() @Get('track/:awb') track(@Param('awb') awb: string) { return this.shipping.track(awb); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('shipping:write')
  @Post('admin/shipments/:orderId') create(@Param('orderId') orderId: string) { return this.shipping.createShipment(orderId); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('shipping:write')
  @Post('admin/awb/:shipmentId') assignAwb(@Param('shipmentId') id: string, @Body() body: { courierId: number }) {
    return this.shipping.assignAwb(id, body.courierId);
  }
}`);

w('shipping/shipping.module.ts', `import { Module } from '@nestjs/common';
import { ShippingController } from './shipping.controller';
import { ShippingRepository } from './shipping.repository';
import { ShippingService } from './shipping.service';
import { OrdersModule } from '../orders/orders.module';
@Module({ imports: [OrdersModule], controllers: [ShippingController], providers: [ShippingService, ShippingRepository], exports: [ShippingService] })
export class ShippingModule {}`);

console.log('Part5:', created.length);
