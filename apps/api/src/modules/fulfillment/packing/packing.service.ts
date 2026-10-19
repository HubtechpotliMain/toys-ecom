import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  createDatabase,
  orderItems,
  orders,
  packingJobItems,
  packingJobs,
  shiprocketOrders,
  users,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { WarehouseAllocationService } from '../allocation/warehouse-allocation.service';
import { FulfillmentGuardService } from '../../orders/fulfillment/fulfillment-guard.service';

function fmtPackage(p: { weightGrams: number | null; lengthCm: number | null; widthCm: number | null; heightCm: number | null }) {
  const kg = p.weightGrams == null ? '—' : (p.weightGrams / 1000).toFixed(3) + ' kg';
  return kg + ', ' + [p.lengthCm, p.widthCm, p.heightCm].map((v) => v ?? '—').join(' x ') + ' cm';
}

@Injectable()
export class PackingService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly engine: OrderEngineService,
    private readonly allocation: WarehouseAllocationService,
    private readonly guard: FulfillmentGuardService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async getPackingQueue(limit = 50) {
    const rows = await this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        fulfillmentStatus: orders.fulfillmentStatus,
        paymentMethod: orders.paymentMethod,
        warehouseId: orders.warehouseId,
        totalAmount: orders.totalAmount,
        createdAt: orders.createdAt,
        guestPhone: orders.guestPhone,
        customerFirstName: users.firstName,
        customerLastName: users.lastName,
        customerEmail: users.email,
        itemCount: sql<number>`(select count(*)::int from order_items where order_items.order_id = ${orders.id})`,
        packingStatus: packingJobs.status,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .leftJoin(packingJobs, eq(packingJobs.orderId, orders.id))
      .where(inArray(orders.status, ['confirmed', 'processing', 'packed', 'ready_to_ship']))
      .orderBy(desc(orders.createdAt))
      .limit(limit);

    return rows.map((r) => ({
      ...r,
      customerName:
        [r.customerFirstName, r.customerLastName].filter(Boolean).join(' ') ||
        r.guestPhone ||
        r.customerEmail ||
        'Guest',
      customerEmail: r.customerEmail ?? r.guestPhone ?? '',
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async startPacking(orderId: string, adminId?: string) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) throw new NotFoundException('Order not found');
    if (!['confirmed', 'processing'].includes(order.status)) {
      throw new BadRequestException(`Cannot start packing from status "${order.status}"`);
    }
    // A confirmed status is not proof of payment: unpaid prepaid and
    // unconfirmed COD orders must never reach the packing bench.
    await this.guard.assertPaymentSettled(orderId, 'start packing');

    if (!order.warehouseId) {
      await this.allocation.allocateForOrder(orderId);
    }
    const [fresh] = await this.db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    const [existing] = await this.db
      .select()
      .from(packingJobs)
      .where(and(eq(packingJobs.orderId, orderId), inArray(packingJobs.status, ['queued', 'in_progress'])))
      .limit(1);

    if (existing) {
      if (existing.status === 'queued') {
        await this.db
          .update(packingJobs)
          .set({ status: 'in_progress', packedBy: adminId, startedAt: new Date(), updatedAt: new Date() })
          .where(eq(packingJobs.id, existing.id));
      }
      if (order.status === 'confirmed') {
        await this.engine.transition({
          orderId,
          toStatus: 'processing',
          actorType: 'admin',
          actorId: adminId,
          notes: 'Packing started',
        });
      }
      return this.getPackingJob(orderId);
    }

    const items = await this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    const [job] = await this.db
      .insert(packingJobs)
      .values({
        orderId,
        warehouseId: fresh?.warehouseId ?? null,
        status: 'in_progress',
        packedBy: adminId,
        startedAt: new Date(),
      })
      .returning();

    if (items.length) {
      await this.db.insert(packingJobItems).values(
        items.map((item) => ({
          packingJobId: job!.id,
          orderItemId: item.id,
          variantId: item.variantId,
          quantityExpected: item.quantity,
          quantityPacked: 0,
          checked: false,
        })),
      );
    }

    if (order.status === 'confirmed') {
      await this.engine.transition({
        orderId,
        toStatus: 'processing',
        actorType: 'admin',
        actorId: adminId,
        notes: 'Packing started',
      });
    }

    return this.getPackingJob(orderId);
  }

  /**
   * Record or correct the physically measured parcel for an order.
   *
   * Deliberately independent of packing-job status. `completePacking` only
   * matches a `queued`/`in_progress` job, so once an order was packed there was
   * no route in the product to supply weight and dimensions — and since the
   * admin UI completed packing without sending any measurements, every such
   * order reached "Create shipment", failed on missing package data, and could
   * only be rescued by editing the database by hand. Warehouse staff can also
   * legitimately re-weigh a parcel after repacking it, so this stays writable
   * until the shipment is actually handed to the courier; the caller enforces
   * that boundary.
   *
   * Values arrive validated (see validateMeasuredPackage) in grams and cm, and
   * are stored in the units the column already uses.
   */
  async recordMeasuredPackage(
    orderId: string,
    input: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number },
    adminId?: string,
    reason?: string,
  ) {
    const [job] = await this.db
      .select()
      .from(packingJobs)
      .where(eq(packingJobs.orderId, orderId))
      .orderBy(desc(packingJobs.createdAt))
      .limit(1);

    if (!job) {
      throw new NotFoundException(
        'No packing job for this order — start packing before recording the package.',
      );
    }

    // Once Shiprocket holds a booking (or one is being created), the parcel the
    // courier was told about is the parcel it will bill and collect. Updating
    // only our copy would leave the booking and our records disagreeing, and
    // this codebase has no Shiprocket cancel/amend call to reconcile them — so
    // refuse, and say what the operator must do instead.
    const [booking] = await this.db
      .select({
        shiprocketShipmentId: shiprocketOrders.shiprocketShipmentId,
        awbCode: shiprocketOrders.awbCode,
        status: shiprocketOrders.status,
      })
      .from(shiprocketOrders)
      .where(eq(shiprocketOrders.orderId, orderId))
      .limit(1);
    if (booking && (booking.shiprocketShipmentId || booking.status === 'create_pending')) {
      throw new ConflictException({
        code: 'PACKAGE_LOCKED_SHIPMENT_BOOKED',
        message:
          `A Shiprocket shipment is already booked for this order${booking.awbCode ? ` (AWB ${booking.awbCode})` : ''}, so the package cannot be changed here — ` +
          'the courier would still bill and collect against the old measurements. ' +
          'Cancel the booking in the Shiprocket dashboard, have it removed here, then re-measure and book again. ' +
          'If the parcel really was packed differently, tell the courier at pickup.',
      });
    }

    const previous = {
      weightGrams: job.packageWeightKg == null ? null : Math.round(Number(job.packageWeightKg) * 1000),
      lengthCm: job.lengthCm == null ? null : Number(job.lengthCm),
      widthCm: job.breadthCm == null ? null : Number(job.breadthCm),
      heightCm: job.heightCm == null ? null : Number(job.heightCm),
    };
    const isCorrection = Object.values(previous).some((v) => v !== null);
    const cleanReason = reason?.trim();
    if (isCorrection && (!cleanReason || cleanReason.length < 3)) {
      throw new BadRequestException({
        code: 'CORRECTION_REASON_REQUIRED',
        message: 'Give a reason for correcting an already-recorded package.',
      });
    }

    await this.db
      .update(packingJobs)
      .set({
        packageWeightKg: (input.weightGrams / 1000).toFixed(3),
        lengthCm: input.lengthCm.toFixed(2),
        breadthCm: input.widthCm.toFixed(2),
        heightCm: input.heightCm.toFixed(2),
        packedBy: adminId ?? job.packedBy,
        updatedAt: new Date(),
      })
      .where(eq(packingJobs.id, job.id));

    await this.engine.appendNote(
      orderId,
      `${isCorrection ? 'Package corrected' : 'Package measured'}: ${(input.weightGrams / 1000).toFixed(3)} kg, ` +
        `${input.lengthCm} x ${input.widthCm} x ${input.heightCm} cm` +
        (isCorrection ? ` (was ${fmtPackage(previous)}) — ${cleanReason}` : ''),
      adminId,
      'admin',
      {
        source: 'package_edit',
        correction: isCorrection,
        previous,
        next: {
          weightGrams: input.weightGrams,
          lengthCm: input.lengthCm,
          widthCm: input.widthCm,
          heightCm: input.heightCm,
        },
        reason: cleanReason ?? null,
        units: { weight: 'g', dimensions: 'cm' },
      },
    );

    return this.getPackingJob(orderId);
  }

  async completePacking(
    orderId: string,
    input: {
      items?: Array<{ orderItemId: string; quantityPacked: number; checked?: boolean }>;
      packageWeightKg?: number;
      lengthCm?: number;
      breadthCm?: number;
      heightCm?: number;
      qualityChecked?: boolean;
      notes?: string;
    },
    adminId?: string,
  ) {
    const [job] = await this.db
      .select()
      .from(packingJobs)
      .where(and(eq(packingJobs.orderId, orderId), inArray(packingJobs.status, ['queued', 'in_progress'])))
      .orderBy(desc(packingJobs.createdAt))
      .limit(1);
    if (!job) throw new NotFoundException('No active packing job for this order');

    if (input.items?.length) {
      for (const line of input.items) {
        await this.db
          .update(packingJobItems)
          .set({
            quantityPacked: line.quantityPacked,
            checked: line.checked ?? true,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(packingJobItems.packingJobId, job.id),
              eq(packingJobItems.orderItemId, line.orderItemId),
            ),
          );
      }
    } else {
      await this.db
        .update(packingJobItems)
        .set({
          quantityPacked: sql`${packingJobItems.quantityExpected}`,
          checked: true,
          updatedAt: new Date(),
        })
        .where(eq(packingJobItems.packingJobId, job.id));
    }

    await this.db
      .update(packingJobs)
      .set({
        status: 'completed',
        completedAt: new Date(),
        packedBy: adminId ?? job.packedBy,
        packageWeightKg: input.packageWeightKg?.toFixed(3),
        lengthCm: input.lengthCm?.toFixed(2),
        breadthCm: input.breadthCm?.toFixed(2),
        heightCm: input.heightCm?.toFixed(2),
        qualityChecked: input.qualityChecked ?? true,
        notes: input.notes ?? job.notes,
        updatedAt: new Date(),
      })
      .where(eq(packingJobs.id, job.id));

    const [order] = await this.db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (order && ['confirmed', 'processing'].includes(order.status)) {
      await this.engine.transition({
        orderId,
        toStatus: 'packed',
        actorType: 'admin',
        actorId: adminId,
        notes: input.notes ?? 'Packing completed',
        eventType: 'fulfillment',
      });
    }

    return this.getPackingJob(orderId);
  }

  async getPackingJob(orderId: string) {
    const [job] = await this.db
      .select()
      .from(packingJobs)
      .where(eq(packingJobs.orderId, orderId))
      .orderBy(desc(packingJobs.createdAt))
      .limit(1);
    if (!job) return null;
    const items = await this.db
      .select()
      .from(packingJobItems)
      .where(eq(packingJobItems.packingJobId, job.id));
    return { ...job, items };
  }

  async getPackingSlip(orderId: string) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) throw new NotFoundException('Order not found');
    const items = await this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    const packing = await this.getPackingJob(orderId);
    const addr = order.shippingAddress as Record<string, string>;

    return {
      orderNumber: order.orderNumber,
      orderId: order.id,
      status: order.status,
      warehouseId: order.warehouseId,
      printedAt: new Date().toISOString(),
      shippingAddress: addr,
      paymentMethod: order.paymentMethod,
      items: items.map((i) => ({
        sku: i.variantSku,
        productName: i.productName,
        quantity: i.quantity,
        attributes: i.variantAttributes,
      })),
      packing,
      checklist: items.map((i) => ({
        sku: i.variantSku,
        productName: i.productName,
        quantity: i.quantity,
        checked: packing?.items.find((p) => p.orderItemId === i.id)?.checked ?? false,
      })),
    };
  }
}
