import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import type { OmsFulfillmentStatus } from '../orders/order-engine/order-lifecycle';
import { ShippingRepository } from './shipping.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { FulfillmentGuardService } from '../orders/fulfillment/fulfillment-guard.service';
import { AppConfigService } from '../../config/config.service';
import { RedisService } from '../../redis/redis.module';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import { PackingService } from '../fulfillment/packing/packing.service';
import { MarketingEventPublisher } from '../marketing/events/marketing-event.publisher';
import { AnalyticsEventPublisher } from '../analytics/events/analytics-event.publisher';
import { normalizeIndianMobile } from './package-estimator';
import { addDaysIst, parseShiprocketEtd } from './delivery-eta';
import { ShiprocketClient } from './shiprocket.client';
import { ShiprocketPickupLocationService } from './pickup-location.service';
import { paymentBlockReason, resolveShiprocketCharges } from './shipment-payment';
import { computeChargeableWeight } from './chargeable-weight';
import { shouldApplyShipmentStatus } from './courier-status-order';
import { applyCourierOrderTransition } from './courier/courier-order-effect';
import { extractWebhookToken, isValidWebhookToken, type WebhookHeaders } from './webhook-auth';
import {
  ShiprocketException,
  ShiprocketPickupLocationException,
  classifyProviderMessage,
} from './shiprocket-errors';
import {
  ShipmentPackageDataMissingException,
  resolveShipmentPackage,
  type ShipmentPackageResolution,
} from './shipment-package';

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

  /**
   * Authenticates a Shiprocket webhook by the static token it carries.
   *
   * Shiprocket sends the token configured in its dashboard, in the header named
   * there — it does not sign the body. See webhook-auth.ts for why this replaced
   * an HMAC check that could never have matched.
   */
  verifyWebhookToken(headers: WebhookHeaders): boolean {
    const secret = this.config.shiprocket.webhookSecret;
    if (!secret) {
      this.logger.warn('SHIPROCKET_WEBHOOK_SECRET not configured — rejecting webhook');
      return false;
    }
    return isValidWebhookToken(extractWebhookToken(headers), secret);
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
    private readonly client: ShiprocketClient,
    private readonly pickupLocations: ShiprocketPickupLocationService,
    private readonly fulfillmentGuard: FulfillmentGuardService,
  ) {}

  /**
   * Authenticated Shiprocket call. Auth, token caching, timeout, retry policy
   * and error classification all live in {@link ShiprocketClient}; this is the
   * thin shim the rest of the service calls.
   */
  private api(
    path: string,
    options: {
      method?: 'GET' | 'POST';
      body?: unknown;
      errorCode?: ConstructorParameters<typeof ShiprocketException>[0];
      retries?: number;
    } = {},
  ): Promise<unknown> {
    return this.client.request(path, options);
  }

  async estimateDelivery(deliveryPincode: string, weightGrams = 500) {
    const pickupPincode = await this.pickupLocations.resolvePickupPincode();
    const weightKg = Math.max(0.1, weightGrams / 1000);
    try {
      const rates = (await this.getRates(pickupPincode, deliveryPincode, weightKg)) as {
        data?: {
          available_courier_companies?: Array<{ etd?: string; estimated_delivery_days?: number | string }>;
        };
      };
      const couriers = rates?.data?.available_courier_companies ?? [];

      // Shiprocket returns couriers ranked by its own recommendation/rate, not
      // by speed, so couriers[0] is not the fastest — it was simply the first.
      // Rank by the earliest date we can actually parse, falling back to the
      // day count, and keep the raw provider values so the ETA resolver (not
      // this method) decides whether they are trustworthy.
      const ranked = couriers
        .map((c) => ({
          courier: c,
          date: parseShiprocketEtd(c.etd),
          days: Number(c.estimated_delivery_days),
        }))
        .sort((a, b) => {
          const aKey = a.date ?? (Number.isFinite(a.days) ? addDaysIst(a.days) : null);
          const bKey = b.date ?? (Number.isFinite(b.days) ? addDaysIst(b.days) : null);
          if (aKey && bKey) return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
          if (aKey) return -1;
          if (bKey) return 1;
          return 0;
        });

      const fastest = ranked[0]?.courier;
      if (fastest) {
        return {
          pincode: deliveryPincode,
          serviceable: true,
          // Raw provider values, deliberately un-defaulted. A missing day count
          // used to become a hardcoded 5, which is a fabricated estimate
          // dressed up as a provider answer.
          estimatedDays: fastest.estimated_delivery_days ?? null,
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
    this.logger.warn(
      `No authoritative Shiprocket delivery estimate for pincode=${deliveryPincode}`,
    );
    return {
      pincode: deliveryPincode,
      serviceable: false,
      estimatedDays: null,
      etd: null,
      weightGrams,
    };
  }

  async getRates(pickupPincode: string, deliveryPincode: string, weight: number, cod = false) {
    return this.api(
      `/courier/serviceability/?pickup_postcode=${pickupPincode}&delivery_postcode=${deliveryPincode}&weight=${weight}&cod=${cod ? 1 : 0}`,
      { errorCode: 'SHIPROCKET_SERVICEABILITY_ERROR' },
    );
  }

  private normalizeShippingPhone(raw: string | undefined | null): string | null {
    return normalizeIndianMobile(raw);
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

  /**
   * The single entry point for "what package is this order shipping in?".
   *
   * Loads the three candidate sources — the packing job's measured parcel, any
   * package already persisted on the shipment row, and the catalog's per-variant
   * logistics data — and hands them to the pure resolver. Callers pass `prefetch`
   * when they already hold the rows, so shipment creation does not re-query.
   */
  async resolveOrderPackage(
    orderId: string,
    prefetch?: {
      items?: Awaited<ReturnType<OrdersRepository['getItems']>>;
      variants?: Awaited<ReturnType<OrdersRepository['getVariants']>>;
      existing?: { packageWeightKg: string | null; lengthCm: string | null; breadthCm: string | null; heightCm: string | null } | null;
    },
  ): Promise<ShipmentPackageResolution> {
    const items = prefetch?.items ?? (await this.orders.getItems(orderId));
    const variants =
      prefetch?.variants ?? (await this.orders.getVariants(items.map((i) => i.variantId)));
    const packing = await this.packing.getPackingJob(orderId);
    const adminPackage = await this.repo.getAdminPackage(orderId);
    const existing =
      prefetch?.existing !== undefined ? prefetch.existing : (await this.repo.findByOrder(orderId))[0] ?? null;

    return resolveShipmentPackage({
      adminPackage,
      items: items.map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
        variantSku: i.variantSku,
      })),
      variants: variants as never,
      packing: packing
        ? {
            packageWeightKg: packing.packageWeightKg,
            lengthCm: packing.lengthCm,
            breadthCm: packing.breadthCm,
            heightCm: packing.heightCm,
          }
        : null,
      override: existing
        ? {
            packageWeightKg: existing.packageWeightKg,
            lengthCm: existing.lengthCm,
            breadthCm: existing.breadthCm,
            heightCm: existing.heightCm,
          }
        : null,
    });
  }

  /**
   * Everything the admin fulfillment page needs to decide whether "Create
   * shipment" can be pressed, including which fields to ask for when it cannot.
   */
  async getShipmentReadiness(orderId: string) {
    const resolution = await this.resolveOrderPackage(orderId);
    const [existing] = await this.repo.findByOrder(orderId);
    return {
      ready: resolution.ready,
      package: resolution.package,
      chargeable: resolution.package ? computeChargeableWeight(resolution.package) : null,
      missing: resolution.missing,
      variantsMissingWeight: resolution.variantsMissingWeight,
      variantsMissingDimensions: resolution.variantsMissingDimensions,
      estimatedFromVariants: resolution.estimatedFromVariants,
      shipmentCreated: Boolean(existing?.shiprocketShipmentId),
      awbAssigned: Boolean(existing?.awbCode),
      awbCode: existing?.awbCode ?? null,
      // The package is locked once the courier holds a booking (see PackingService).
      packageLocked: Boolean(existing?.shiprocketShipmentId) || existing?.status === 'create_pending',
    };
  }

  /**
   * Asks Shiprocket whether it already holds an order under our order number.
   *
   * This is the guard against the classic double-shipment: we call
   * `/orders/create/adhoc`, Shiprocket accepts it, and our process dies before
   * writing the ids. The admin clicks again, our table still looks empty, and
   * without this check a second live parcel is booked.
   *
   * Best-effort by design. If the lookup itself fails we return null and let
   * creation proceed — the alternative is refusing to ship because a read
   * failed, which is worse. It never invents an id: only an exact match on the
   * channel order id counts.
   */
  private async findExistingShiprocketOrder(
    orderNumber: string,
  ): Promise<{ shiprocketOrderId: string; raw: Record<string, unknown> } | null> {
    try {
      const res = (await this.api(`/orders?search=${encodeURIComponent(orderNumber)}&per_page=25`, {
        errorCode: 'SHIPROCKET_ORDER_CREATE_ERROR',
        retries: 1,
      })) as { data?: Array<Record<string, unknown>> };

      const match = (res?.data ?? []).find(
        (o) => String(o.channel_order_id ?? '').trim() === orderNumber,
      );
      if (!match) return null;

      const srOrderId = String(match.id ?? '');
      if (!srOrderId) return null;

      // Shiprocket nests the shipment under the order row; take the first.
      const shipments = (match.shipments ?? []) as
        | Array<Record<string, unknown>>
        | Record<string, unknown>;
      const shipment = Array.isArray(shipments) ? shipments[0] : shipments;
      const srShipmentId = String((shipment as Record<string, unknown>)?.id ?? '');

      return {
        shiprocketOrderId: srOrderId,
        raw: { order_id: srOrderId, shipment_id: srShipmentId, reconciled: true },
      };
    } catch (err) {
      this.logger.warn(
        `SHIPROCKET_ORDER_LOOKUP_FAILED orderNumber=${orderNumber} reason=${
          err instanceof Error ? err.message : String(err)
        } — proceeding with creation`,
      );
      return null;
    }
  }

  async createShipment(orderId: string, adminId?: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (!['packed', 'ready_to_ship', 'processing', 'confirmed'].includes(order.status)) {
      throw new BadRequestException(`Cannot create shipment from status "${order.status}"`);
    }

    // Prepaid goods must not leave the warehouse before the money is captured.
    // COD is deliberately exempt — it is unpaid by design until the courier
    // collects, so gating it on payment status would block every COD order.
    const paymentBlock = paymentBlockReason(order);
    if (paymentBlock) {
      this.logger.warn(
        `SHIPROCKET_ORDER_CREATE_BLOCKED order=${orderId} reason=${paymentBlock.code} paymentMethod=${order.paymentMethod} paymentStatus=${order.paymentStatus}`,
      );
      throw new BadRequestException(paymentBlock.message);
    }
    // The column check above trusts payment_status; this one requires the
    // verified gateway capture (prepaid) or the customer's COD confirmation.
    await this.fulfillmentGuard.assertPaymentSettled(orderId, 'create a shipment');

    const [existing] = await this.repo.findByOrder(orderId);
    if (existing?.shiprocketShipmentId) {
      return { shiprocketOrder: existing, response: null, reused: true };
    }

    // One live booking per order across ALL couriers. Without this an order
    // booked with Amazon could also be booked here, and a customer would get two
    // parcels (and two charges).
    const otherCourier = await this.repo.findActiveCourierShipment(orderId);
    if (otherCourier) {
      throw new ConflictException(
        `This order already has an active ${otherCourier.provider} booking (${otherCourier.status}). Cancel it first if you want to ship with Shiprocket instead.`,
      );
    }
    if ((await this.repo.adminPackageCount(orderId)) > 1) {
      throw new BadRequestException(
        'This order has several packages entered. Shiprocket ships one package per shipment — reduce it to one package, or split the order.',
      );
    }

    if (!order.warehouseId) {
      await this.allocation.allocateForOrder(orderId);
    }
    const [freshOrder] = await this.orders.findById(orderId);
    const addr = (freshOrder ?? order).shippingAddress as Record<string, string>;
    const items = await this.orders.getItems(orderId);
    const variants = await this.orders.getVariants(items.map((i) => i.variantId));
    // One resolver decides the carton for every caller — rate quoting, shipment
    // creation, courier selection, the label and the admin readiness panel — so
    // no two parts of the system can disagree about what is in the box. It
    // never substitutes a default: a gap comes back as `ready: false`.
    const resolution = await this.resolveOrderPackage(orderId, { items, variants, existing });
    if (!resolution.ready || !resolution.package) {
      // Structured, so the admin UI can render a package-entry form from
      // `missing` instead of parsing this sentence.
      throw new ShipmentPackageDataMissingException(resolution);
    }

    const pkg = resolution.package;
    const weightKg = pkg.weightGrams / 1000;
    const length = pkg.lengthCm;
    const breadth = pkg.widthCm;
    const height = pkg.heightCm;

    if (resolution.variantsMissingWeight.length && pkg.source === 'VARIANT_DEFAULT') {
      // Partial catalog data still under-declares. Loud, but not blocking: some
      // real weight is better than none and the order can still go out.
      this.logger.warn(
        `Order ${orderId} shipping with partial weight data — no weight on: ${resolution.variantsMissingWeight.join(', ')}`,
      );
    }

    const email = (freshOrder ?? order).guestPhone || addr.email || 'customer@example.com';
    const isCod = (freshOrder ?? order).paymentMethod === 'cod';

    const charges = resolveShiprocketCharges(freshOrder ?? order);
    if (!charges.reconciled) {
      // Shiprocket derives the COD collectable from these figures, so a gap is
      // money the courier would not collect. Never silent.
      this.logger.error(
        `SHIPROCKET_CHARGES_UNRECONCILED order=${orderId} storedTotal=${(freshOrder ?? order).totalAmount} derivedTotal=${charges.derivedTotal} isCod=${isCod}`,
      );
    }

    // A parcel with no reachable phone number fails at the delivery attempt, not
    // at creation — so validate it here rather than letting Shiprocket accept a
    // blank/malformed number and discovering it days later as an NDR.
    const phone = this.normalizeShippingPhone(addr.phone);
    if (!phone) {
      throw new BadRequestException(
        `Cannot create the shipment: the delivery address has no valid 10-digit mobile number (got "${addr.phone ?? ''}"). Correct the order's shipping address and retry.`,
      );
    }

    // Validated against the account's live pickup-address list. This never
    // sends a nickname Shiprocket has not just confirmed it has — a mismatch
    // raises ShiprocketPickupLocationException here, naming the real options,
    // instead of becoming an opaque 422 from /orders/create/adhoc.
    const { location: pickup, source: pickupSource } = await this.pickupLocations.resolveForOrder(
      (freshOrder ?? order).warehouseId,
    );

    const payload = {
      order_id: (freshOrder ?? order).orderNumber,
      order_date: (freshOrder ?? order).createdAt.toISOString().split('T')[0],
      pickup_location: pickup.name,
      billing_customer_name: addr.fullName ?? 'Customer',
      billing_last_name: '',
      billing_address: addr.line1 ?? '',
      billing_city: addr.city ?? '',
      billing_pincode: addr.postalCode ?? '',
      billing_state: addr.state ?? '',
      billing_country: addr.country ?? 'IN',
      billing_email: email,
      billing_phone: phone,
      shipping_is_billing: true,
      order_items: items.map((i) => ({
        name: i.productName,
        sku: i.variantSku,
        units: i.quantity,
        selling_price: parseFloat(i.unitPrice),
        // Shiprocket accepts a per-line discount, tax rate and HSN. These were
        // omitted, so the Shiprocket-side order value did not reconcile with
        // ours and the courier invoice carried no HSN — a compliance gap on any
        // shipment where an e-waybill is required.
        discount: parseFloat(i.discountAmount ?? '0') || 0,
        tax: parseFloat(i.gstRate ?? '0') || 0,
        hsn: i.hsnCode ?? undefined,
      })),
      payment_method: isCod ? 'COD' : 'Prepaid',
      // Order-level money, reconciled against the stored order total so
      // Shiprocket's COD collectable matches what we actually charge. The
      // gift-wrap fee is inside total_amount but in no column of its own, so
      // without giftwrap_charges a gift-wrapped COD parcel is under-collected.
      sub_total: charges.subTotal,
      shipping_charges: charges.shippingCharges,
      total_discount: charges.totalDiscount,
      giftwrap_charges: charges.giftwrapCharges,
      // COD handling fee (orders.cod_fee). Part of what the courier collects.
      transaction_charges: charges.transactionCharges,
      length,
      breadth,
      height,
      weight: weightKg,
    };

    this.logger.log(
      `SHIPROCKET_ORDER_CREATE_STARTED order=${orderId} orderNumber=${payload.order_id} pickupLocation="${pickup.name}" pickupSource=${pickupSource} packageSource=${pkg.source} weightKg=${weightKg} dims=${length}x${breadth}x${height}`,
    );

    // A previous attempt may have reached Shiprocket and died before we could
    // persist the ids — a timeout, a deploy, a crash. Adopt that order instead
    // of creating a second live one for the same customer parcel.
    const reconciled = await this.findExistingShiprocketOrder(payload.order_id);
    if (reconciled) {
      this.logger.warn(
        `SHIPROCKET_ORDER_CREATE_RECONCILED order=${orderId} orderNumber=${payload.order_id} shiprocketOrderId=${reconciled.shiprocketOrderId} reason=already_exists_at_provider`,
      );
    }

    // Marks the attempt in our own data BEFORE the call, so a crash mid-flight
    // leaves evidence that a Shiprocket order may exist for this order number.
    // Two clicks (or two admins) must not both reach Shiprocket. Claim the
    // attempt row atomically right before the external call; the loser gets a
    // 409. A claim left by a crash mid-flight expires after two minutes, and
    // the retry adopts any order Shiprocket already holds (reconciliation above).
    const row = existing
      ? (await this.repo.claimCreateAttempt(existing.id))[0]
      : await this.repo.createAttemptRow(orderId);
    if (!row) {
      throw new ConflictException('A shipment is already being created for this order. Refresh in a moment.');
    }

    let data: Record<string, unknown>;
    if (reconciled) {
      data = reconciled.raw;
    } else {
      try {
        data = (await this.api('/orders/create/adhoc', {
          method: 'POST',
          body: payload,
          errorCode: 'SHIPROCKET_ORDER_CREATE_ERROR',
          // Deliberately not retried: /orders/create/adhoc is not idempotent, so
          // replaying a timeout could produce two live shipments. Recovery is
          // the reconciliation above on the admin's next click.
          retries: 0,
        })) as Record<string, unknown>;
      } catch (err) {
        const code = err instanceof ShiprocketException ? err.code : 'SHIPROCKET_ORDER_CREATE_ERROR';
        this.logger.error(
          `SHIPROCKET_ORDER_CREATE_FAILED order=${orderId} orderNumber=${payload.order_id} code=${code} reason=${err instanceof Error ? err.message : String(err)}`,
        );
        // The failure is recorded, never swallowed: the order stays un-shipped
        // and the admin sees the classified reason.
        await this.repo.update(row.id, { status: 'create_failed' });
        throw err;
      }
    }

    if (data.message && !data.order_id && !data.shipment_id) {
      const providerMessage = String(data.message);
      this.logger.error(
        `SHIPROCKET_ORDER_CREATE_FAILED order=${orderId} providerMessage=${providerMessage}`,
      );
      await this.repo.update(row.id, { status: 'create_failed' });
      // A 200 with a prose message is still a rejection. Classify it the same
      // way as a 4xx so the pickup-location case reaches the admin as such.
      if (providerMessage.toLowerCase().includes('pickup location')) {
        const available = await this.pickupLocations.listPickupLocations(true);
        throw new ShiprocketPickupLocationException({
          configured: pickup.name,
          available: available.filter((l) => l.active).map((l) => l.name),
          source: pickupSource,
          providerMessage,
        });
      }
      throw new ShiprocketException(
        classifyProviderMessage(providerMessage, 'SHIPROCKET_ORDER_CREATE_ERROR'),
        { message: providerMessage, providerMessage },
      );
    }

    const shiprocketOrderId = String(data.order_id ?? '');
    const shiprocketShipmentId = String(data.shipment_id ?? '');

    this.logger.log(
      `SHIPROCKET_ORDER_CREATE_SUCCESS order=${orderId} shiprocketOrderId=${shiprocketOrderId} shiprocketShipmentId=${shiprocketShipmentId}`,
    );

    const [sr] = await this.repo.update(row.id, {
      shiprocketOrderId,
      shiprocketShipmentId,
      warehouseId: (freshOrder ?? order).warehouseId,
      status: 'created',
      packageWeightKg: weightKg.toFixed(3),
      lengthCm: length.toFixed(2),
      breadthCm: breadth.toFixed(2),
      heightCm: height.toFixed(2),
    });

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

    // Idempotency. A second click on "Assign courier" used to call Shiprocket
    // again and overwrite the AWB on the row, orphaning the first waybill —
    // which stays live and billable at the courier, and leaves the customer's
    // tracking link pointing at a number nothing will ever move under.
    if (sr.awbCode) {
      this.logger.log(
        `SHIPROCKET_AWB_ASSIGN_SKIPPED order=${orderId} reason=already_assigned awb=${sr.awbCode}`,
      );
      return { shipment: sr, response: null, reused: true };
    }

    this.logger.log(`SHIPROCKET_AWB_ASSIGN_STARTED order=${orderId} courierId=${courierId}`);

    let data: Record<string, unknown>;
    try {
      data = (await this.api('/courier/assign/awb', {
        method: 'POST',
        body: {
          shipment_id: Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId,
          courier_id: courierId,
        },
        errorCode: 'SHIPROCKET_AWB_ERROR',
        // A retried AWB request can mint a second waybill at the courier, so
        // transient failures are surfaced rather than replayed.
        retries: 0,
      })) as Record<string, unknown>;
    } catch (err) {
      this.logger.error(
        `SHIPROCKET_AWB_ASSIGN_FAILED order=${orderId} reason=${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }

    const response = data.response as Record<string, unknown> | undefined;
    const responseData = (response?.data ?? data) as Record<string, unknown>;
    const awb = String(responseData?.awb_code ?? data.awb_code ?? '');
    const courierName = String(
      responseData?.courier_name ?? data.courier_name ?? responseData?.courier_company_id ?? '',
    );

    if (!awb) {
      this.logger.error(
        `SHIPROCKET_AWB_ASSIGN_FAILED order=${orderId} providerMessage=${String((data as { message?: string }).message ?? 'no awb in response')}`,
      );
      throw new BadRequestException(
        String((data as { message?: string }).message ?? 'AWB assignment failed'),
      );
    }

    this.logger.log(
      `SHIPROCKET_AWB_ASSIGN_SUCCESS order=${orderId} awb=${awb} courier=${courierName || courierId}`,
    );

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
      body: { shipment_id: [Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId] },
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

    // Idempotent: a label is a pure function of the AWB, so re-requesting it
    // only burns a Shiprocket call and risks a second document for the same
    // parcel. Return the one we already hold.
    if (sr.labelUrl) {
      this.logger.log(`SHIPROCKET_LABEL_GENERATE_SKIPPED order=${orderId} reason=already_generated`);
      return { shipment: sr, labelUrl: sr.labelUrl, response: null, reused: true };
    }

    this.logger.log(`SHIPROCKET_LABEL_GENERATE_STARTED order=${orderId} awb=${sr.awbCode}`);

    let data: Record<string, unknown>;
    try {
      data = (await this.api('/courier/generate/label', {
        method: 'POST',
        body: { shipment_id: [Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId] },
        errorCode: 'SHIPROCKET_LABEL_ERROR',
      })) as Record<string, unknown>;
    } catch (err) {
      this.logger.error(
        `SHIPROCKET_LABEL_GENERATE_FAILED order=${orderId} reason=${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }

    const labelUrl = String(
      (data as { label_url?: string }).label_url ??
        ((data as { response?: { data?: { label?: { label?: string } } } }).response?.data?.label?.label) ??
        '',
    );

    if (labelUrl) {
      this.logger.log(`SHIPROCKET_LABEL_GENERATE_SUCCESS order=${orderId} awb=${sr.awbCode}`);
    } else {
      this.logger.warn(`SHIPROCKET_LABEL_GENERATE_PENDING order=${orderId} awb=${sr.awbCode}`);
    }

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
      body: { shipment_id: [Number(sr.shiprocketShipmentId) || sr.shiprocketShipmentId] },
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
      body: { ids: [Number(sr.shiprocketOrderId) || sr.shiprocketOrderId] },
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
    // Same resolver as shipment creation, so the courier list an admin picks
    // from is quoted against the parcel that will actually be handed over —
    // previously this quoted from variant defaults even when the warehouse had
    // measured a heavier box, and the chosen rate then did not hold.
    const resolution = await this.resolveOrderPackage(orderId, { items, variants });
    // Quote from the pincode the parcel is actually collected from, so the rate
    // the admin picks is the rate that holds at AWB time.
    const pickupPincode = await this.pickupLocations.resolvePickupPincode(order.warehouseId);
    const deliveryPincode = addr.postalCode ?? '';
    const isCod = order.paymentMethod === 'cod';
    // Quoting, unlike createShipment, must still return something when the
    // package is incomplete — an admin needs to see courier options even for an
    // order that isn't shippable yet. Floor the weight so Shiprocket's
    // serviceability call has a usable figure; `estimated` tells the caller the
    // quote is not based on complete data.
    const resolvedWeightKg = (resolution.package?.weightGrams ?? 0) / 1000;
    const quoteWeightKg = resolvedWeightKg > 0 ? resolvedWeightKg : 0.5;
    const rates = (await this.getRates(pickupPincode, deliveryPincode, quoteWeightKg, isCod)) as {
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
      weightKg: quoteWeightKg,
      packageSource: resolution.package?.source ?? null,
      estimated: !resolution.ready,
      itemsMissingWeight: resolution.variantsMissingWeight,
      itemsMissingDimensions: resolution.variantsMissingDimensions,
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
    // Only an event that ran to COMPLETION counts as a duplicate. The row is
    // written before processing so concurrent deliveries are rejected, but the
    // check used to fire on mere existence — so if the handler then threw
    // part-way (a shipment lookup, a status transition, a notification), the
    // row left behind made Shiprocket's retry look like a duplicate and the
    // tracking update was lost for good. `processed` was already being tracked
    // and marked; it just wasn't consulted here.
    const [existing] = await this.repo.findWebhookByHash(payloadHash);
    if (existing?.processed) {
      this.logger.debug(`Shiprocket webhook duplicate ignored (hash=${payloadHash.slice(0, 16)}…)`);
      return { processed: false, reason: 'duplicate' };
    }

    const awb = String(payload.awb ?? payload.awb_code ?? '');
    const eventType = String(payload.current_status ?? payload.status ?? 'updated');

    // Reuse the existing unprocessed row on a retry — payload_hash is the
    // dedupe key, so re-inserting it would collide.
    const [webhookEvent] = existing
      ? [existing]
      : await this.repo.saveWebhookEvent({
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
    // Every event is kept in the tracking history below, but only a forward move
    // may change the shipment's current status (see courier-status-order.ts).
    if (shouldApplyShipmentStatus(sr.status, internalStatus)) {
      await this.repo.update(sr.id, { status: internalStatus });
    } else {
      this.logger.warn(`Courier event ignored for shipment status: awb=${awb} current=${sr.status} event=${internalStatus}`);
    }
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

    // Late, duplicate or out-of-order events must not move the order backwards or
    // re-notify the customer. This transition is forced, so the guard lives here.
    const outcome = await applyCourierOrderTransition(
      { orders: this.orders, engine: this.orderEngine },
      {
        orderId: sr.orderId,
        target: { orderStatus: orderToStatus, fulfillmentStatus },
        // Item quantities are handled above, on the first in-motion event.
        shipItems: false,
        actorType: 'webhook',
        notes: `Shiprocket: ${rawStatus}`,
        metadata: { awb: sr.awbCode ?? awb, shiprocketStatus: rawStatus, internalStatus },
      },
    );
    if (!outcome.applied) {
      this.logger.warn(
        `Courier event not applied to order ${sr.orderId}: order=${outcome.fromStatus ?? 'missing'} event=${internalStatus} would set ${orderToStatus}`,
      );
      if (webhookEvent) await this.repo.markWebhookProcessed(webhookEvent.id);
      return { processed: true, internalStatus, skipped: 'stale_or_inapplicable_event' };
    }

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
