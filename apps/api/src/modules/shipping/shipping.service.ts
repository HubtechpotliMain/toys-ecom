import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import type { OmsFulfillmentStatus } from '../orders/order-engine/order-lifecycle';
import { ShippingRepository } from './shipping.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { AppConfigService } from '../../config/config.service';
import { RedisService } from '../../redis/redis.module';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import { PackingService } from '../fulfillment/packing/packing.service';
import { MarketingEventPublisher } from '../marketing/events/marketing-event.publisher';
import { AnalyticsEventPublisher } from '../analytics/events/analytics-event.publisher';

/** Timeout for Shiprocket API calls in milliseconds. */
const SR_TIMEOUT_MS = 20_000;

/**
 * Shiprocket auth tokens are valid for ~240 hours (10 days) per Shiprocket's own
 * documentation. Cache for 228 hours (9.5 days) — under the real lifetime with a
 * safety margin, but nowhere near CACHE_TTL.MEDIUM's 5 minutes, which forced a
 * fresh /auth/login call roughly every 5 minutes on any Shiprocket-touching
 * request (needless load + real risk of Shiprocket rate-limiting/flagging
 * excessive logins from one API user).
 */
const SR_TOKEN_TTL_SECONDS = 228 * 60 * 60;

/** Normalized internal shipment statuses derived from Shiprocket status strings. */
type InternalShipmentStatus =
  | 'created'
  | 'awb_assigned'
  | 'pickup_scheduled'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'ndr'
  | 'rto_initiated'
  | 'rto_in_transit'
  | 'rto_delivered'
  | 'failed'
  | 'shipped';

function mapShiprocketStatus(raw: string): InternalShipmentStatus {
  const s = raw.toLowerCase();
  if (s.includes('delivered') && !s.includes('rto') && !s.includes('return')) return 'delivered';
  if (s.includes('out for delivery') || s.includes('out_for_delivery')) return 'out_for_delivery';
  if (s.includes('picked up') || s.includes('picked_up')) return 'picked_up';
  if (s.includes('pickup scheduled') || s.includes('pickup_scheduled')) return 'pickup_scheduled';
  if (s.includes('in transit') || s.includes('in_transit')) return 'in_transit';
  if (s.includes('rto') && s.includes('delivered')) return 'rto_delivered';
  if (s.includes('rto') && s.includes('transit')) return 'rto_in_transit';
  if (s.includes('rto')) return 'rto_initiated';
  if (s.includes('ndr') || s.includes('undelivered') || s.includes('delivery failed')) return 'ndr';
  if (s.includes('cancelled') || s.includes('canceled')) return 'cancelled';
  if (s.includes('awb') || s.includes('shipment created')) return 'awb_assigned';
  return 'shipped';
}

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

  private async authenticate(): Promise<string> {
    const cached = await this.redis.get('shiprocket:token');
    if (cached) {
      this.token = cached;
      return this.token;
    }
    const { email, password } = this.config.shiprocket;
    if (!email || !password) throw new BadRequestException('Shiprocket not configured');
    const res = await this.srFetch(`${this.config.shiprocket.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json()) as { token?: string };
    if (!data.token) throw new BadRequestException('Shiprocket auth failed');
    this.token = data.token;
    await this.redis.set('shiprocket:token', data.token, SR_TOKEN_TTL_SECONDS);
    return this.token;
  }

  /** Wraps fetch with an AbortSignal timeout so Shiprocket never hangs a request indefinitely. */
  private async srFetch(url: string, opts: RequestInit = {}): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SR_TIMEOUT_MS);
    try {
      return await fetch(url, { ...opts, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private async api(path: string, options: RequestInit = {}, retried = false): Promise<unknown> {
    const token = await this.authenticate();
    const res = await this.srFetch(`${this.config.shiprocket.baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers as Record<string, string>),
      },
    });

    // On 401, clear the cached token and retry once with a fresh token.
    if (res.status === 401 && !retried) {
      this.logger.warn('Shiprocket 401 — clearing cached token and retrying');
      await this.redis.del('shiprocket:token');
      this.token = null;
      return this.api(path, options, true);
    }

    // Surface rate-limit errors clearly.
    if (res.status === 429) {
      const retryAfter = res.headers.get('Retry-After') ?? '60';
      throw new BadRequestException(`Shiprocket rate limit hit — retry after ${retryAfter}s`);
    }

    return res.json();
  }

  async estimateDelivery(deliveryPincode: string, weightGrams = 500) {
    const pickupPincode = this.config.shiprocket.pickupPincode;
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
    } catch (err) {
      // Shiprocket unreachable/misconfigured — fall through to the
      // heuristic below, but log it. This was previously silent, so a
      // misconfigured/expired Shiprocket integration in production could
      // degrade every delivery estimate on the storefront to this fake
      // heuristic indefinitely with no signal anywhere that it was happening.
      this.logger.warn(
        `Shiprocket serviceability check failed for pincode=${deliveryPincode}, falling back to heuristic estimate: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    const pin = parseInt(deliveryPincode.slice(0, 1), 10);
    const estimatedDays = pin <= 4 ? 3 : pin <= 6 ? 5 : 7;
    this.logger.warn(
      `No Shiprocket couriers returned for pincode=${deliveryPincode}, using heuristic estimate (fallback path)`,
    );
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
    const res = await this.srFetch(url, { headers: { Authorization: `Bearer ${token}` } });
    return res.json();
  }

  private computePackage(
    items: Array<{ variantId: string; quantity: number }>,
    variants: Array<{ variant: { id: string; weightGrams: number | null; lengthCm: string | null; widthCm: string | null; heightCm: string | null } }>,
  ) {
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

    const email = (freshOrder ?? order).guestEmail || addr.email || 'customer@example.com';
    const isCod = (freshOrder ?? order).paymentMethod === 'cod';

    const pickupLocation = this.config.shiprocket.pickupLocation;

    const payload = {
      order_id: (freshOrder ?? order).orderNumber,
      order_date: (freshOrder ?? order).createdAt.toISOString().split('T')[0],
      pickup_location: pickupLocation,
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

  async schedulePickup(orderId: string, adminId?: string) {
    const [sr] = await this.repo.findByOrder(orderId);
    if (!sr?.shiprocketShipmentId) {
      throw new NotFoundException('Shipment not found or AWB not assigned yet');
    }
    if (!sr.awbCode) {
      throw new BadRequestException('Assign AWB before scheduling pickup');
    }

    const data = (await this.api('/courier/generate/pickup', {
      method: 'POST',
      body: JSON.stringify({ shipment_id: [Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId] }),
    })) as Record<string, unknown>;

    const pickupAt = new Date();
    const [updated] = await this.repo.update(sr.id, {
      status: 'pickup_scheduled',
      pickupScheduledAt: pickupAt,
    });

    await this.orderEngine.transition({
      orderId,
      toStatus: 'ready_to_ship',
      actorType: 'admin',
      actorId: adminId,
      eventType: 'fulfillment',
      notes: `Pickup scheduled — AWB ${sr.awbCode}`,
      metadata: { awb: sr.awbCode, pickupAt: pickupAt.toISOString() },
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

  async generateManifest(orderId: string, adminId?: string) {
    const [sr] = await this.repo.findByOrder(orderId);
    if (!sr?.shiprocketShipmentId) {
      throw new NotFoundException('Shipment not found or missing Shiprocket shipment id');
    }
    if (!sr.awbCode) {
      throw new BadRequestException('Assign AWB before generating manifest');
    }

    const data = (await this.api('/manifests/generate', {
      method: 'POST',
      body: JSON.stringify({ shipment_id: [Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId] }),
    })) as Record<string, unknown>;

    const manifestUrl = String(
      (data as { manifest_url?: string }).manifest_url ??
        (data as { data?: { manifest_url?: string } }).data?.manifest_url ??
        '',
    );

    const [updated] = manifestUrl
      ? await this.repo.update(sr.id, { manifestUrl })
      : [sr];

    await this.orderEngine.appendNote(
      orderId,
      manifestUrl ? 'Manifest generated' : 'Manifest generation requested',
      adminId,
      'admin',
    );

    return { shipment: updated, manifestUrl: manifestUrl || sr.manifestUrl, response: data };
  }

  async generateInvoice(orderId: string, adminId?: string) {
    const [sr] = await this.repo.findByOrder(orderId);
    if (!sr?.shiprocketOrderId) {
      throw new NotFoundException('Shipment not found — create Shiprocket order first');
    }

    const data = (await this.api('/orders/print/invoice', {
      method: 'POST',
      body: JSON.stringify({ ids: [Number(sr.shiprocketOrderId) || sr.shiprocketOrderId] }),
    })) as Record<string, unknown>;

    const invoiceUrl = String(
      (data as { invoice_url?: string }).invoice_url ??
        (data as { data?: { invoice_url?: string } }).data?.invoice_url ??
        '',
    );

    const [updated] = invoiceUrl
      ? await this.repo.update(sr.id, { invoiceUrl })
      : [sr];

    await this.orderEngine.appendNote(
      orderId,
      invoiceUrl ? 'Shipping invoice generated' : 'Invoice generation requested',
      adminId,
      'admin',
    );

    return { shipment: updated, invoiceUrl: invoiceUrl || (sr as { invoiceUrl?: string }).invoiceUrl, response: data };
  }

  async getAvailableCouriers(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const addr = order.shippingAddress as Record<string, string>;
    const items = await this.orders.getItems(orderId);
    const variants = await this.orders.getVariants(items.map((i) => i.variantId));
    const dims = this.computePackage(items, variants);
    const pickupPincode = this.config.shiprocket.pickupPincode;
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
    // ─── Idempotency: hash the entire payload to detect duplicates ──────────
    const payloadHash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const [existing] = await this.repo.findWebhookByHash(payloadHash);
    if (existing) {
      this.logger.debug(`Shiprocket webhook duplicate ignored (hash=${payloadHash.slice(0, 16)}…)`);
      return { processed: false, reason: 'duplicate' };
    }

    const awb = String(payload.awb ?? payload.awb_code ?? '');
    const eventType = String(payload.current_status ?? payload.status ?? 'updated');

    // Save the event record immediately so concurrent duplicates are rejected.
    const [webhookEvent] = await this.repo.saveWebhookEvent({
      payloadHash,
      awbCode: awb || undefined,
      eventType,
      processed: false,
      rawPayload: payload,
    });

    // ─── Find shipment by AWB or shipment_id ───────────────────────────────
    let [sr] = awb ? await this.repo.findByAwb(awb) : [undefined];
    if (!sr) {
      const shipmentId = String(payload.shipment_id ?? payload.sr_order_id ?? '');
      if (shipmentId) {
        [sr] = await this.repo.findByShiprocketShipmentId(shipmentId);
      }
    }
    if (!sr) {
      this.logger.warn(`Shiprocket webhook — no shipment found for awb=${awb}`);
      return { processed: false, reason: 'shipment_not_found' };
    }

    const rawStatus = String(payload.current_status ?? payload.status ?? 'updated');
    const internalStatus = mapShiprocketStatus(rawStatus);

    // ─── Persist tracking history ──────────────────────────────────────────
    await this.repo.update(sr.id, { status: internalStatus });
    await this.repo.addTracking({
      shiprocketOrderId: sr.id,
      status: rawStatus,
      location: String(payload.location ?? ''),
      activity: String(payload.activity ?? ''),
      timestamp: new Date(),
      rawPayload: payload,
    });
    await this.repo.addTrackingEvent({
      shiprocketOrderId: sr.id,
      status: internalStatus,
      location: String(payload.location ?? ''),
      description: String(payload.activity ?? payload.current_status ?? rawStatus),
      occurredAt: new Date(),
      rawPayload: payload,
    });

    // ─── Map to order-level transitions ───────────────────────────────────
    let orderToStatus = 'shipped';
    let fulfillmentStatus: OmsFulfillmentStatus = 'shipped';
    let notificationLabel = rawStatus;

    switch (internalStatus) {
      case 'delivered':
        orderToStatus = 'delivered';
        fulfillmentStatus = 'delivered';
        notificationLabel = 'Delivered';
        break;
      case 'out_for_delivery':
        orderToStatus = 'out_for_delivery';
        fulfillmentStatus = 'shipped';
        break;
      case 'in_transit':
      case 'picked_up':
        orderToStatus = 'shipped';
        fulfillmentStatus = 'shipped';
        break;
      case 'ndr':
        orderToStatus = 'shipped';
        fulfillmentStatus = 'shipped';
        this.logger.warn(`NDR for order ${sr.orderId} — AWB ${awb}`);
        break;
      case 'rto_initiated':
      case 'rto_in_transit':
        orderToStatus = 'shipped';
        fulfillmentStatus = 'shipped';
        this.logger.warn(`RTO initiated for order ${sr.orderId} — AWB ${awb}`);
        break;
      case 'rto_delivered':
        orderToStatus = 'partially_returned';
        fulfillmentStatus = 'returned';
        notificationLabel = 'RTO: Returned to origin';
        break;
      case 'cancelled':
        orderToStatus = 'cancelled';
        fulfillmentStatus = 'unfulfilled';
        break;
    }

    // Capture shippedAt on first in-motion event.
    if (!sr.shippedAt && ['shipped', 'in_transit', 'picked_up', 'out_for_delivery'].includes(internalStatus)) {
      await this.repo.update(sr.id, { shippedAt: new Date() });
      await this.updateShippedQuantities(sr.orderId);
    }

    await this.orderEngine.transition({
      orderId: sr.orderId,
      toStatus: orderToStatus,
      fulfillmentStatus,
      actorType: 'webhook',
      eventType: 'fulfillment',
      notes: `Shiprocket: ${rawStatus}`,
      metadata: { awb: sr.awbCode ?? awb, shiprocketStatus: rawStatus, internalStatus },
      force: true,
    });

    await this.orderNotifications.sendShipmentUpdate(sr.orderId, notificationLabel);

    // ─── Post-delivery analytics ───────────────────────────────────────────
    if (internalStatus === 'delivered') {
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

    // Mark webhook event as processed.
    if (webhookEvent) {
      await this.repo.markWebhookProcessed(webhookEvent.id);
    }

    return { processed: true, internalStatus };
  }
}
