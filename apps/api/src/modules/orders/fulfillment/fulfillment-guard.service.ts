import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrdersRepository } from '../orders.repository';
import { OrdersAdminRepository } from '../orders-admin.repository';
import { isPaymentSettled, derivePaymentState, assessFulfillment } from './order-fulfillment-policy';

/**
 * Write-path enforcement of the fulfillment policy for services outside the
 * orders module (packing, shipment creation). Reads the order and its payment
 * evidence fresh on every call — eligibility is never cached, so a refund or a
 * failed reconciliation between page load and click still blocks the action.
 */
@Injectable()
export class FulfillmentGuardService {
  constructor(
    private readonly orders: OrdersRepository,
    private readonly adminRepo: OrdersAdminRepository,
  ) {}

  async evidenceFor(orderId: string) {
    return this.adminRepo.getPaymentEvidence(orderId);
  }

  /** Throws unless the order's payment side permits physical fulfillment work. */
  async assertPaymentSettled(orderId: string, action: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const evidence = await this.adminRepo.getPaymentEvidence(orderId);
    if (isPaymentSettled(order, evidence)) return { order, evidence };
    const assessment = assessFulfillment(order, evidence);
    const reason = assessment.blocker?.message ?? `Payment state is "${derivePaymentState(order, evidence)}".`;
    throw new BadRequestException({
      message: `Cannot ${action}: ${reason}`,
      code: assessment.blocker?.code ?? 'FULFILLMENT_BLOCKED',
      paymentState: assessment.paymentState,
    });
  }
}
