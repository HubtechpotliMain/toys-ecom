declare module '@cashfreepayments/cashfree-js' {
  export interface CashfreeCheckoutResult {
    /** Present when the payment could not be initialised or was declined. */
    error?: { message?: string; code?: string; type?: string };
    /** Present for redirect-target flows once the gateway hands control back. */
    redirect?: boolean;
    /** Present on a completed in-modal payment. */
    paymentDetails?: { paymentMessage?: string; [key: string]: unknown };
  }

  export function load(options: { mode: 'sandbox' | 'production' }): Promise<{
    checkout: (options: {
      paymentSessionId: string;
      redirectTarget?: string;
    }) => Promise<CashfreeCheckoutResult | void>;
  }>;
}
