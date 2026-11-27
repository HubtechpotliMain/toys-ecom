import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { DbTransaction } from '@repo/database';
import { OrdersRepository } from '../orders.repository';
import {
  FULFILLMENT_FOR_STATUS,
  OrderTransitionInput,
  canTransitionStatus,
  getAllowedTransitions,
} from './order-lifecycle';

@Injectable()
export class OrderEngineService {
  constructor(private readonly repo: OrdersRepository) {}

  getAllowedTransitions(status: string) {
    return getAllowedTransitions(status);
  }

  async recordCreated(orderId: string, notes = 'Order created', actorType: 'customer' | 'system' = 'system', tx?: DbTransaction) {
    await this.repo.addStatusHistory({
      orderId,
      eventType: 'status_change',
      fromStatus: null,
      toStatus: 'pending',
      paymentStatusFrom: null,
      paymentStatusTo: 'pending',
      fulfillmentStatusFrom: null,
      fulfillmentStatusTo: 'unfulfilled',
      actorType,
      notes,
    }, tx);
  }

  async transition(input: OrderTransitionInput) {
    const [order] = await this.repo.findById(input.orderId, input.tx);
    if (!order) throw new NotFoundException('Order not found');

    const toStatus = input.toStatus ?? order.status;
    if (input.toStatus && !input.force && !canTransitionStatus(order.status, input.toStatus)) {
      throw new BadRequestException(
        `Cannot transition order from "${order.status}" to "${input.toStatus}". Allowed: ${getAllowedTransitions(order.status).join(', ') || 'none'}`,
      );
    }

    const paymentStatus = input.paymentStatus ?? (order.paymentStatus as OrderTransitionInput['paymentStatus']);
    let fulfillmentStatus =
      input.fulfillmentStatus ??
      (FULFILLMENT_FOR_STATUS[toStatus] as OrderTransitionInput['fulfillmentStatus'] | undefined) ??
      (order.fulfillmentStatus as OrderTransitionInput['fulfillmentStatus']);

    const patch: Record<string, unknown> = {};
    if (input.toStatus && input.toStatus !== order.status) {
      patch.status = input.toStatus;
    }
    if (input.paymentStatus && input.paymentStatus !== order.paymentStatus) {
      patch.paymentStatus = input.paymentStatus;
    }
    if (fulfillmentStatus && fulfillmentStatus !== order.fulfillmentStatus) {
      patch.fulfillmentStatus = fulfillmentStatus;
    }
    if (toStatus === 'cancelled') {
      patch.cancelledAt = new Date();
    }
    if (toStatus === 'completed') {
      patch.completedAt = new Date();
    }

    if (patch.status !== undefined) {
      // Conditional on the status validated above: a concurrent transition that
      // landed first makes this one stale, so it is refused, not applied on top.
      const updated = await this.repo.updateIfStatus(input.orderId, order.status, patch as never, input.tx);
      if (!updated.length) {
        throw new ConflictException(
          'This order was updated by someone else a moment ago. Refresh and try again.',
        );
      }
    } else if (Object.keys(patch).length > 0) {
      await this.repo.update(input.orderId, patch as never, input.tx);
    }

    const eventType =
      input.eventType ??
      (input.paymentStatus && input.paymentStatus !== order.paymentStatus
        ? 'payment'
        : input.fulfillmentStatus && !input.toStatus
          ? 'fulfillment'
          : 'status_change');

    await this.repo.addStatusHistory({
      orderId: input.orderId,
      eventType,
      fromStatus: order.status,
      toStatus,
      paymentStatusFrom: order.paymentStatus,
      paymentStatusTo: paymentStatus ?? order.paymentStatus,
      fulfillmentStatusFrom: order.fulfillmentStatus,
      fulfillmentStatusTo: fulfillmentStatus ?? order.fulfillmentStatus,
      actorType: input.actorType ?? 'system',
      actorId: input.actorId,
      createdBy: input.actorId,
      notes: input.notes ?? null,
      metadata: input.metadata ?? {},
      ipAddress: input.ipAddress,
    }, input.tx);

    const [updated] = await this.repo.findById(input.orderId, input.tx);
    return updated!;
  }

  async appendNote(
    orderId: string,
    notes: string,
    actorId?: string,
    actorType: 'admin' | 'system' = 'admin',
    metadata?: Record<string, unknown>,
    tx?: DbTransaction,
  ) {
    const [order] = tx ? await this.repo.findById(orderId, tx) : await this.repo.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    await this.repo.addStatusHistory({
      orderId,
      eventType: 'note',
      fromStatus: order.status,
      toStatus: order.status,
      actorType,
      actorId,
      createdBy: actorId,
      notes,
      metadata: metadata ?? {},
    }, tx);
    return order;
  }
}
