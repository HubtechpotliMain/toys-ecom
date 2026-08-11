import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { ShippingRepository } from './shipping.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { AppConfigService } from '../../config/config.service';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import { PackingService } from '../fulfillment/packing/packing.service';
import { MarketingEventPublisher } from '../marketing/events/marketing-event.publisher';
import { AnalyticsEventPublisher } from '../analytics/events/analytics-event.publisher';

@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);
  private token: string | null = null;

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    const secret = this.config.shiprocket.webhookSecret;
    if (!secret) {
      this.logger.warn('SHIPROCKET_WEBHOOK_SECRET not configured — rejecting webhook');
      return false;
    }
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    try {
      return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
    } catch {
      return false;
    }
  }

  constructor(
    private readonly repo: ShippingRepository,
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly orderNotifications: OrderNotificationService,
    private readonly allocation: WarehouseAllocationService,
    private readonly packing: PackingService,
    private readonly marketingEvents: MarketingEventPublisher,
    private readonly analyticsEvents: AnalyticsEventPublisher,
  ) {}

  private async authenticate() {
    const cached = await this.redis.get('shiprocket:token');
    if (cached) {
      this.token = cached;
      return this.token;
    }
    const { email, password } = this.config.shiprocket;
    if (!email || !password) throw new BadRequestException('Shiprocket not configured');
    const res = await fetch(`${this.config.shiprocket.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json()) as { token?: string };
    if (!data.token) throw new BadRequestException('Shiprocket auth failed');
    this.token = data.token;
    await this.redis.set('shiprocket:token', data.token, CACHE_TTL.MEDIUM);
    return this.token;
  }

  private async api(path: string, options: RequestInit = {}) {
    const token = await this.authenticate();
    const res = await fetch(`${this.config.shiprocket.baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers as Record<string, string>),
      },
    });
    return res.json();
  }

  async estimateDelivery(deliveryPincode: string, weightGrams = 500) {
    const pickupPincode = '421302';
    const weightKg = Math.max(0.1, weightGrams / 1000);
    try {
      const rates = (await this.getRates(pickupPincode, deliveryPincode, weightKg)) as {
        data?: { available_courier_companies?: Array<{ etd?: string; estimated_delivery_days?: number }> };
      };
      const couriers = rates?.data?.available_courier_companies ?? [];
      const fastest = couriers[0];
      if (fastest) {
        return {
          pincode: deliveryPincode,
          serviceable: true,
          estimatedDays: fastest.estimated_delivery_days ?? 5,
          etd: fastest.etd ?? null,
          weightGrams,
        };
      }
    } catch {
      // fall through
    }
    const pin = parseInt(deliveryPincode.slice(0, 1), 10);
    const estimatedDays = pin <= 4 ? 3 : pin <= 6 ? 5 : 7;
    return {
      pincode: deliveryPincode,
      serviceable: deliveryPincode.length === 6,
      estimatedDays,
      etd: null,
      weightGrams,
    };
  }

  async getRates(pickupPincode: string, deliveryPincode: string, weight: number, cod = false) {
    const token = await this.authenticate();
    const url = `${this.config.shiprocket.baseUrl}/courier/serviceability/?pickup_postcode=${pickupPincode}&delivery_postcode=${deliveryPincode}&weight=${weight}&cod=${cod ? 1 : 0}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    return res.json();
  }

  private computePackage(items: Array<{ variantId: string; quantity: number }>, variants: Array<{ variant: { id: string; weightGrams: number | null; lengthCm: string | null; widthCm: string | null; heightCm: string | null } }>) {
    const variantById = new Map(variants.map((v) => [v.variant.id, v.variant]));
    let totalWeightGrams = 0;
    let maxL = 0;
    let maxW = 0;
    let maxH = 0;
    for (const item of items) {
      const v = variantById.get(item.variantId);
      const qty = item.quantity ?? 1;
      totalWeightGrams += Math.max(0, Number(v?.weightGrams ?? 0)) * qty;
      maxL = Math.max(maxL, Number(v?.lengthCm ?? 0));
      maxW = Math.max(maxW, Number(v?.widthCm ?? 0));
      maxH = Math.max(maxH, Number(v?.heightCm ?? 0));
    }
    return {
      weightKg: Math.max(0.1, totalWeightGrams / 1000),
      length: maxL > 0 ? maxL : 10,
      breadth: maxW > 0 ? maxW : 10,
      height: maxH > 0 ? maxH : 10,
    };
  }

  async getShipment(orderId: string) {
    const [sr] = await this.repo.findByOrder(orderId);
    if (!sr) return null;
    const history = await this.repo.getTracking(sr.id);
    const events = await this.repo.getTrackingEvents(sr.id);
    return {
      ...sr,
      trackingUrl: sr.trackingUrl ?? (sr.awbCode ? `https://shiprocket.co/tracking/${sr.awbCode}` : null),
      history,
      events,
    };
  }

  async createShipment(orderId: string, adminId?: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (!['packed', 'ready_to_ship', 'processing', 'confirmed'].includes(order.status)) {
      throw new BadRequestException(`Cannot create shipment from status "${order.status}"`);
    }

    const [existing] = await this.repo.findByOrder(orderId);
    if (existing?.shiprocketShipmentId) {
      return { shiprocketOrder: existing, response: null, reused: true };
    }

    if (!order.warehouseId) {
      await this.allocation.allocateForOrder(orderId);
    }
    const [freshOrder] = await this.orders.findById(orderId);
    const addr = (freshOrder ?? order).shippingAddress as Record<string, string>;
    const items = await this.orders.getItems(orderId);
    const variants = await this.orders.getVariants(items.map((i) => i.variantId));
    const packing = await this.packing.getPackingJob(orderId);
    const dims = this.computePackage(items, variants);

    const weightKg = packing?.packageWeightKg ? Number(packing.packageWeightKg) : dims.weightKg;
    const length = packing?.lengthCm ? Number(packing.lengthCm) : dims.length;
    const breadth = packing?.breadthCm ? Number(packing.breadthCm) : dims.breadth;
    const height = packing?.heightCm ? Number(packing.heightCm) : dims.height;

    const email =
      (freshOrder ?? order).guestEmail ||
      addr.email ||
      'customer@example.com';
    const isCod = (freshOrder ?? order).paymentMethod === 'cod';

    const payload = {
      order_id: (freshOrder ?? order).orderNumber,
      order_date: (freshOrder ?? order).createdAt.toISOString().split('T')[0],
      pickup_location: 'Primary',
      billing_customer_name: addr.fullName ?? 'Customer',
      billing_last_name: '',
      billing_address: addr.line1 ?? '',
      billing_city: addr.city ?? '',
      billing_pincode: addr.postalCode ?? '',
      billing_state: addr.state ?? '',
      billing_country: addr.country ?? 'IN',
      billing_email: email,
      billing_phone: addr.phone ?? '',
      shipping_is_billing: true,
      order_items: items.map((i) => ({
        name: i.productName,
        sku: i.variantSku,
        units: i.quantity,
        selling_price: parseFloat(i.unitPrice),
      })),
      payment_method: isCod ? 'COD' : 'Prepaid',
      sub_total: parseFloat((freshOrder ?? order).subtotal),
      length,
      breadth,
      height,
      weight: weightKg,
    };

    const data = (await this.api('/orders/create/adhoc', {
      method: 'POST',
      body: JSON.stringify(payload),
    })) as Record<string, unknown>;

    if (data.message && !data.order_id && !data.shipment_id) {
      throw new BadRequestException(String(data.message ?? 'Shiprocket create failed'));
    }

    const shiprocketOrderId = String(data.order_id ?? '');
    const shiprocketShipmentId = String(data.shipment_id ?? '');

    let sr;
    if (existing) {
      [sr] = await this.repo.update(existing.id, {
        shiprocketOrderId,
        shiprocketShipmentId,
        warehouseId: (freshOrder ?? order).warehouseId,
        status: 'created',
        packageWeightKg: weightKg.toFixed(3),
        lengthCm: length.toFixed(2),
        breadthCm: breadth.toFixed(2),
        heightCm: height.toFixed(2),
      });
    } else {
      [sr] = await this.repo.create({
        orderId,
        warehouseId: (freshOrder ?? order).warehouseId,
        shiprocketOrderId,
        shiprocketShipmentId,
        status: 'created',
        packageWeightKg: weightKg.toFixed(3),
        lengthCm: length.toFixed(2),
        breadthCm: breadth.toFixed(2),
        heightCm: height.toFixed(2),
      });
    }

    await this.orderEngine.transition({
      orderId,
      toStatus: 'ready_to_ship',
      actorType: 'admin',
      actorId: adminId,
      eventType: 'fulfillment',
      notes: `Shiprocket shipment created (${shiprocketShipmentId || shiprocketOrderId})`,
      metadata: { shiprocketOrderId, shiprocketShipmentId },
      force: true,
    });

    return { shiprocketOrder: sr, response: data, reused: false };
  }

  async assignAwb(orderId: string, courierId: number, adminId?: string) {
    const [sr] = await this.repo.findByOrder(orderId);
    if (!sr) throw new NotFoundException('Shipment not found — create shipment first');
    if (!sr.shiprocketShipmentId) {
      throw new BadRequestException('Missing Shiprocket shipment id — recreate shipment');
    }

    const data = (await this.api('/courier/assign/awb', {
      method: 'POST',
      body: JSON.stringify({
        shipment_id: Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId,
        courier_id: courierId,
      }),
    })) as Record<string, unknown>;

    const response = data.response as Record<string, unknown> | undefined;
    const responseData = (response?.data ?? data) as Record<string, unknown>;
    const awb = String(responseData?.awb_code ?? data.awb_code ?? '');
    const courierName = String(
      responseData?.courier_name ?? data.courier_name ?? responseData?.courier_company_id ?? '',
    );

    if (!awb) {
      throw new BadRequestException(
        String((data as { message?: string }).message ?? 'AWB assignment failed'),
      );
    }

    const trackingUrl = `https://shiprocket.co/tracking/${awb}`;
    const [updated] = await this.repo.update(sr.id, {
      awbCode: awb,
      courierId: String(courierId),
      courierName: courierName || undefined,
      status: 'awb_assigned',
      trackingUrl,
    });

    await this.orderEngine.transition({
      orderId,
      toStatus: 'ready_to_ship',
      actorType: 'admin',
      actorId: adminId,
      eventType: 'fulfillment',
      notes: `AWB assigned: ${awb}${courierName ? ` (${courierName})` : ''}`,
      metadata: { awb, courierId },
      force: true,
    });

    return { shipment: updated, response: data };
  }

  async generateLabel(orderId: string, adminId?: string) {
    const [sr] = await this.repo.findByOrder(orderId);
    if (!sr?.shiprocketShipmentId) {
      throw new NotFoundException('Shipment not found or missing Shiprocket shipment id');
    }
    if (!sr.awbCode) {
      throw new BadRequestException('Assign AWB before generating label');
    }

    const data = (await this.api('/courier/generate/label', {
      method: 'POST',
      body: JSON.stringify({ shipment_id: [Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId] }),
    })) as Record<string, unknown>;

    const labelUrl = String(
      (data as { label_url?: string }).label_url ??
        ((data as { response?: { data?: { label?: { label?: string } } } }).response?.data?.label?.label) ??
        '',
    );

    const [updated] = await this.repo.update(sr.id, {
      labelUrl: labelUrl || sr.labelUrl,
      status: labelUrl ? 'label_generated' : sr.status,
    });

    await this.orderEngine.appendNote(
      orderId,
      labelUrl ? `Shipping label generated` : 'Label generation requested',
      adminId,
      'admin',
    );

    return { shipment: updated, labelUrl: updated?.labelUrl ?? labelUrl, response: data };
  }

  async getAvailableCouriers(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const addr = order.shippingAddress as Record<string, string>;
    const items = await this.orders.getItems(orderId);
    const variants = await this.orders.getVariants(items.map((i) => i.variantId));
    const dims = this.computePackage(items, variants);
    const pickupPincode = '421302';
    const deliveryPincode = addr.postalCode ?? '';
    const isCod = order.paymentMethod === 'cod';
    const rates = (await this.getRates(pickupPincode, deliveryPincode, dims.weightKg, isCod)) as {
      data?: {
        available_courier_companies?: Array<{
          courier_company_id: number;
          courier_name: string;
          rate: number;
          etd?: string;
          estimated_delivery_days?: number;
        }>;
      };
    };
    return {
      couriers: rates?.data?.available_courier_companies ?? [],
      weightKg: dims.weightKg,
      deliveryPincode,
    };
  }

  async markShipped(orderId: string, adminId?: string) {
    const [sr] = await this.repo.findByOrder(orderId);
    if (!sr?.awbCode) throw new BadRequestException('AWB required before marking shipped');

    await this.repo.update(sr.id, { status: 'shipped', shippedAt: new Date() });
    await this.orders.markItemsShipped(orderId);

    await this.orderEngine.transition({
      orderId,
      toStatus: 'shipped',
      fulfillmentStatus: 'shipped',
      actorType: 'admin',
      actorId: adminId,
      eventType: 'fulfillment',
      notes: `Marked shipped — AWB ${sr.awbCode}`,
      metadata: { awb: sr.awbCode },
      force: true,
    });

    await this.orderNotifications.sendShipmentUpdate(orderId, 'Shipped');
    return this.getShipment(orderId);
  }

  private async updateShippedQuantities(orderId: string) {
    await this.orders.markItemsShipped(orderId);
  }

  async track(awb: string) {
    const [sr] = await this.repo.findByAwb(awb);
    if (!sr) throw new NotFoundException('Shipment not found');
    const history = await this.repo.getTracking(sr.id);
    const events = await this.repo.getTrackingEvents(sr.id);
    const data = await this.api(`/courier/track/awb/${awb}`);
    return { awb, status: sr.status, history, events, live: data };
  }

  async handleWebhook(payload: Record<string, unknown>) {
    const awb = String(payload.awb ?? payload.awb_code ?? '');
    let [sr] = awb ? await this.repo.findByAwb(awb) : [undefined];
    if (!sr) {
      const shipmentId = String(payload.shipment_id ?? payload.sr_order_id ?? '');
      if (shipmentId) {
        [sr] = await this.repo.findByShiprocketShipmentId(shipmentId);
      }
    }
    if (!sr) return { processed: false };

    const status = String(payload.current_status ?? payload.status ?? 'updated');
    await this.repo.update(sr.id, { status });
    await this.repo.addTracking({
      shiprocketOrderId: sr.id,
      status,
      location: String(payload.location ?? ''),
      activity: String(payload.activity ?? ''),
      timestamp: new Date(),
      rawPayload: payload,
    });
    await this.repo.addTrackingEvent({
      shiprocketOrderId: sr.id,
      status,
      location: String(payload.location ?? ''),
      description: String(payload.activity ?? payload.current_status ?? status),
      occurredAt: new Date(),
      rawPayload: payload,
    });

    const lower = status.toLowerCase();
    const delivered = lower.includes('delivered');
    const outForDelivery = lower.includes('out for delivery') || lower.includes('out_for_delivery');
    const toStatus = delivered ? 'delivered' : outForDelivery ? 'out_for_delivery' : 'shipped';

    if (toStatus === 'shipped' && !sr.shippedAt) {
      await this.repo.update(sr.id, { shippedAt: new Date() });
      await this.updateShippedQuantities(sr.orderId);
    }

    await this.orderEngine.transition({
      orderId: sr.orderId,
      toStatus,
      fulfillmentStatus: delivered ? 'delivered' : 'shipped',
      actorType: 'webhook',
      eventType: 'fulfillment',
      notes: `Shiprocket: ${status}`,
      metadata: { awb: sr.awbCode ?? awb, shiprocketStatus: status },
      force: true,
    });
    await this.orderNotifications.sendShipmentUpdate(sr.orderId, status);

    if (delivered) {
      const [order] = await this.orders.findById(sr.orderId);
      if (order?.userId) {
        this.marketingEvents.emit({
          eventType: 'order.delivered',
          userId: order.userId,
          payload: { orderId: sr.orderId, orderNumber: order.orderNumber, awb: sr.awbCode },
        });
      }
      this.analyticsEvents.emit({
        eventName: 'order.delivered',
        userId: order?.userId,
        sourceModule: 'orders',
        properties: {
          orderId: sr.orderId,
          orderNumber: order?.orderNumber,
          awb: sr.awbCode,
        },
      });
    }

    return { processed: true };
  }
}
