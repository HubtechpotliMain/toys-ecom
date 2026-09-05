import { CFPaymentGatewayService, type CFErrorResponse } from 'react-native-cashfree-pg-sdk';
import { CFDropCheckoutPayment, CFEnvironment, CFSession, CFThemeBuilder } from 'cashfree-pg-api-contract';
import type { PaymentSessionResponse } from '@repo/types';
import { colors } from '@/core/ui/theme';
import { logger } from '@/core/observability/logger';

export type CashfreeOutcome = { kind: 'verify'; orderId: string } | { kind: 'error'; orderId: string; message: string; userClosed: boolean };

const CLOSED_RE = /clos|dismiss|cancel|back/i;

/**
 * Thin adapter over Cashfree's native drop-in checkout.
 *
 * Only the `paymentSessionId` and the *backend-declared* environment are used —
 * the app never decides sandbox vs production itself. The SDK's callbacks are
 * surfaced as a promise; the caller MUST treat `verify` as "modal finished",
 * never as "paid": the backend verify/webhook path is the only truth.
 */
export function openCashfreeCheckout(session: PaymentSessionResponse): Promise<CashfreeOutcome> {
  const env = session.paymentEnv === 'production' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX;
  const cfSession = new CFSession(session.paymentSessionId, session.cashfreeOrderId, env);
  const theme = new CFThemeBuilder()
    .setNavigationBarBackgroundColor(colors.brand)
    .setNavigationBarTextColor('#FFFFFF')
    .setButtonBackgroundColor(colors.brand)
    .setButtonTextColor('#FFFFFF')
    .setPrimaryTextColor(colors.text)
    .setSecondaryTextColor(colors.textSecondary)
    .build();
  const payment = new CFDropCheckoutPayment(cfSession, null, theme);

  return new Promise<CashfreeOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: CashfreeOutcome) => {
      if (settled) return;
      settled = true;
      CFPaymentGatewayService.removeCallback();
      resolve(outcome);
    };
    CFPaymentGatewayService.setCallback({
      onVerify(orderID: string) {
        logger.breadcrumb('payment', 'cashfree.onVerify', { orderID });
        finish({ kind: 'verify', orderId: orderID });
      },
      onError(error: CFErrorResponse, orderID: string) {
        let message = 'Payment could not be completed.';
        try {
          message = error.getMessage?.() || message;
        } catch {
          /* SDK error object without accessor */
        }
        const userClosed = CLOSED_RE.test(message) || /USER_CANCEL|CANCELLED/i.test(safeCode(error));
        logger.breadcrumb('payment', 'cashfree.onError', { orderID, userClosed, code: safeCode(error) });
        finish({ kind: 'error', orderId: orderID, message, userClosed });
      },
    });
    try {
      CFPaymentGatewayService.doPayment(payment);
    } catch (err) {
      finish({ kind: 'error', orderId: session.cashfreeOrderId, message: err instanceof Error ? err.message : 'Unable to open the payment screen.', userClosed: false });
    }
  });
}

function safeCode(error: CFErrorResponse): string {
  try {
    return error.getCode?.() ?? '';
  } catch {
    return '';
  }
}
