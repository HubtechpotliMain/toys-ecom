import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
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
    const res = await fetch(`${this.config.shiprocket.baseUrl}/auth/login`, {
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
    const res = await fetch(`${this.config.shiprocket.baseUrl}${path}`, {
      ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(options.headers as Record<string, string>) },
    });
    return res.json();
  }

  async getRates(pickupPincode: string, deliveryPincode: string, weight: number, cod = false) {
    return this.api('/courier/serviceability/', {
      method: 'GET',
    }).catch(async () => {
      const token = await this.authenticate();
      const url = `${this.config.shiprocket.baseUrl}/courier/serviceability/?pickup_postcode=${pickupPincode}&delivery_postcode=${deliveryPincode}&weight=${weight}&cod=${cod ? 1 : 0}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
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
    const data = await this.api('/courier/assign/awb', { method: 'POST', body: JSON.stringify({ shipment_id: shiprocketOrderId, courier_id: courierId }) }) as Record<string, unknown>;
    const response = data.response as Record<string, unknown> | undefined;
    const responseData = response?.data as Record<string, unknown> | undefined;
    const awb = String(responseData?.awb_code ?? data.awb_code ?? '');
    const [sr] = await this.repo.findByOrder(shiprocketOrderId);
    if (sr && awb) await this.repo.update(sr.id, { awbCode: awb, courierName: String(data.courier_name ?? ''), status: 'awb_assigned' });
    return data;
  }

  async track(awb: string) {
    const [sr] = await this.repo.findByAwb(awb);
    if (!sr) throw new NotFoundException('Shipment not found');
    const history = await this.repo.getTracking(sr.id);
    const data = await this.api(`/courier/track/awb/${awb}`);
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
}
